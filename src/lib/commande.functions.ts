import { createServerFn } from "@tanstack/react-start";
import { getRequestIP } from "@tanstack/react-start/server";
import { z } from "zod";

import { codePostalBelge, langueValide, MAX_PRECISION, MAX_PRENOM } from "@/lib/commande";
import { creerCommande, lireLienCommande } from "@/lib/commande.server";
import { MAX_LIGNES_PANIER, MAX_PAR_LIGNE } from "@/lib/panier";

const demande = z.object({
  cle: z.uuid(),
  lignes: z
    .array(
      z.object({
        id: z.uuid(),
        taille: z.string().min(1).max(12),
        quantite: z.number().int().min(1).max(MAX_PAR_LIGNE),
      }),
    )
    .min(1)
    .max(MAX_LIGNES_PANIER),
  prenom: z.string().min(1).max(MAX_PRENOM),
  mode: z.enum(["retrait", "livraison"]),
  ville: z.uuid().nullable(),
  codePostal:z.string().max(4).default(""),
  precision: z.string().max(MAX_PRECISION),
  code: z.string().max(20).nullable(),
  langue: z.string().transform(langueValide).catch("fr"),
  totalCentimes: z.number().int().min(0).max(1_000_000_000),
  piege: z.string().max(200),
}).superRefine((d,c)=>{if(d.mode==="livraison"&&!codePostalBelge.safeParse(d.codePostal).success)c.addIssue({code:"custom",path:["codePostal"],message:"Code postal belge invalide"});});

/**
 * Crée la commande : le navigateur envoie les articles (produit, taille, quantité), le prénom, le mode,
 * la ville, la précision, le code, la langue, le total affiché et une clé unique. Jamais un prix imposé.
 */
export const envoyerCommande = createServerFn({ method: "POST" })
  .inputValidator((d) => demande.parse(d))
  .handler(async ({ data }) =>
    creerCommande(data, getRequestIP({ xForwardedFor: true }) ?? "inconnue"),
  );

/** Le lien WhatsApp d'une commande déjà envoyée, pour celui qui en garde la clé le temps de sa visite. */
export const lienDeCommande = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ cle: z.uuid() }).parse(d))
  .handler(async ({ data }) => ({ lien: await lireLienCommande(data.cle) }));
