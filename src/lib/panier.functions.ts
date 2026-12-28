import { createServerFn } from "@tanstack/react-start";
import { getRequestIP } from "@tanstack/react-start/server";
import { z } from "zod";

import { MAX_LIGNES_PANIER, MAX_PAR_LIGNE } from "@/lib/panier";
import {
  lireChoix,
  lireEtatPanier,
  lireFacettesChoix,
  lireFiche,
  lireResumePanier,
  verifierCodePromo,
} from "@/lib/panier.server";

const lignes = z
  .array(
    z.object({
      id: z.uuid(),
      taille: z.string().min(1).max(12),
      quantite: z.number().int().min(1).max(MAX_PAR_LIGNE),
    }),
  )
  .max(MAX_LIGNES_PANIER);

const choix = z.object({
  cat: z.string().regex(/^[a-z]{2,4}$/),
  t: z.string().max(12),
  m: z.string().max(40),
  pack: z.uuid().optional(),
  ligne: z.number().int().min(0).max(50).optional(),
});

function demandeDeChoix(d: z.infer<typeof choix>) {
  return {
    cat: d.cat,
    t: d.t,
    m: d.m,
    ...(d.pack !== undefined && d.ligne !== undefined ? { pack: d.pack, ligne: d.ligne } : {}),
  };
}

/** Fiche d'un produit visible et en stock : photos, prix, conseil, stock par taille plafonné à 5. */
export const ficheProduit = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ reference: z.string().regex(/^[A-Z]{2,4}-\d{1,6}$/),langue:z.enum(["fr","nl","en"]).optional() }).parse(d))
  .handler(async ({ data }) => lireFiche(data.reference,data.langue));

/** Nombre de pièces, montant et avancement du pack : le navigateur n'envoie que des identifiants et des quantités. */
export const resumePanier = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        lignes: z
          .array(
            z.object({
              id: z.uuid(),
              taille: z.string().min(1).max(12),
              quantite: z.number().int().min(1).max(MAX_PAR_LIGNE),
            }),
          )
          .max(MAX_LIGNES_PANIER),
        pack: z.uuid().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => lireResumePanier(data.lignes, data.pack));

/** Page du panier : prix et stock du moment, packs, villes de retrait, livraison et calcul du serveur. */
export const etatPanier = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ lignes }).parse(d))
  .handler(async ({ data }) => lireEtatPanier(data.lignes));

/** Vérifie un code promo ; les essais ratés sont limités par visiteur. */
export const verifierCode = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ code: z.string().max(40) }).parse(d))
  .handler(async ({ data }) => verifierCodePromo(data.code, getRequestIP({ xForwardedFor: true }) ?? "inconnue"));

/** Fenêtre de choix d'un article : 12 produits en stock d'une catégorie, pour une taille et un modèle. */
export const listerChoix = createServerFn({ method: "GET" })
  .inputValidator((d) => choix.extend({ page: z.number().int().min(0).max(100000) }).parse(d))
  .handler(async ({ data }) => lireChoix(demandeDeChoix(data), data.page));

export const facettesChoix = createServerFn({ method: "GET" })
  .inputValidator((d) => choix.parse(d))
  .handler(async ({ data }) => lireFacettesChoix(demandeDeChoix(data)));
