import {verifierFrancais} from "./traductions";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { CHEMIN_PHOTO_VALIDE } from "@/lib/photos";
import { jetonAdmin } from "@/lib/admin-jeton";
import { adminDeLaRequete } from "@/lib/commandes-admin.server";
import {
  appliquerLot,
  enregistrerFiche,
  enregistrerStock,
  modifierTaille,
  supprimerProduit,
  type ReponseFiche,
  type ReponseLot,
  type ReponseStock,
  type ReponseTaille,
  type ReponseSuppression,
} from "@/lib/produits-admin.server";

const lignesStock = z
  .array(
    z.object({
      taille: z.string().min(1).max(12),
      attendu: z.number().int().min(0).max(100_000),
      nouveau: z.number().int().min(0).max(999),
    }),
  )
  .max(60);

/** Stock rapide : seules les tailles changées, avec la valeur lue au départ. */
export const enregistrerLeStock = createServerFn({ method: "POST" })
  .middleware([jetonAdmin])
  .inputValidator((d) => z.object({ produitId: z.uuid(), lignes: lignesStock.min(1) }).parse(d))
  .handler(async ({ data }): Promise<ReponseStock> => {
    const admin = await adminDeLaRequete();
    if (!admin) return { etat: "interdit" };
    return enregistrerStock(admin, data.produitId, data.lignes);
  });

const fiche = z.object({
  id: z.uuid().nullable(),
  nom: z.string().trim().max(160),
  marqueId: z.uuid().nullable(),
  categorieId: z.uuid(),
  modele: z.string().trim().min(1).max(40),
  prixCentimes: z.number().int().min(0).max(99_999_999),
  conseil: z.string().max(120),
  conseilNl: z.string().max(120).optional(),
  conseilEn: z.string().max(120).optional(),
  visible: z.boolean(),
  photos: z
    .array(
      z.object({
        chemin: z.string().regex(CHEMIN_PHOTO_VALIDE),
        affichage: z.enum(["remplir", "entiere"]),
      }),
    )
    .max(12),
  stocks: lignesStock,
  retirerTailles: z.boolean(),
  tailles: z.array(z.string().min(1).max(12)).max(60),
}).superRefine((d,ctx)=>{try{verifierFrancais(d.conseil,d.conseilNl,d.conseilEn);}catch{ctx.addIssue({code:"custom",message:"Le texte français est obligatoire.",path:["conseil"]});}});

/** Fiche complète d'un produit, nouveau ou existant. */
export const enregistrerLaFiche = createServerFn({ method: "POST" })
  .middleware([jetonAdmin])
  .inputValidator((d) => fiche.parse(d))
  .handler(async ({ data }): Promise<ReponseFiche> => {
    const admin = await adminDeLaRequete();
    if (!admin) return { etat: "interdit" };
    return enregistrerFiche(admin, data);
  });

const lot = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["cacher", "afficher"]), ids: z.array(z.uuid()).min(1).max(200) }),
  z.object({
    action: z.literal("prix"),
    lignes: z
      .array(
        z.object({
          id: z.uuid(),
          ancien: z.number().int().min(0).max(99_999_999),
          nouveau: z.number().int().min(1).max(99_999_999),
        }),
      )
      .min(1)
      .max(200),
  }),
]);

/** Cacher, afficher ou changer le prix de plusieurs produits : tous ou aucun. */
export const appliquerAuLot = createServerFn({ method: "POST" })
  .middleware([jetonAdmin])
  .inputValidator((d) => lot.parse(d))
  .handler(async ({ data }): Promise<ReponseLot> => {
    const admin = await adminDeLaRequete();
    if (!admin) return { etat: "interdit" };
    return appliquerLot(admin, data);
  });

/** Suppression définitive d'un produit. Les commandes gardent leur copie de l'article. */
export const supprimerLeProduit = createServerFn({ method: "POST" })
  .middleware([jetonAdmin])
  .inputValidator((d) => z.object({ id: z.uuid() }).parse(d))
  .handler(async ({ data }): Promise<ReponseSuppression> => {
    const admin = await adminDeLaRequete();
    if (!admin) return { etat: "interdit" };
    return supprimerProduit(admin, data.id);
  });

/** Ajouter ou supprimer une taille : compte admin vérifié, puis transaction unique dans la base. */
export const modifierLaTaille = createServerFn({ method: "POST" })
  .middleware([jetonAdmin])
  .inputValidator((d) => z.object({
    produitId: z.uuid(),
    action: z.enum(["ajouter", "supprimer"]),
    taille: z.string().trim().min(1).max(12),
    attendu: z.number().int().min(0).max(100_000),
  }).parse(d))
  .handler(async ({ data }): Promise<ReponseTaille> => {
    const admin = await adminDeLaRequete();
    if (!admin) return { etat: "interdit" };
    return modifierTaille(admin, data);
  });

export const completerLesIdentites = createServerFn({method:"POST"}).middleware([jetonAdmin]).inputValidator(d=>z.object({lignes:z.array(z.object({id:z.uuid(),marqueId:z.uuid().nullable(),modele:z.string().trim().min(1).max(40)})).min(1).max(200)}).parse(d)).handler(async({data})=>{const admin=await adminDeLaRequete();if(!admin)throw new Error("Interdit");const {completerIdentites}=await import("./produits-admin.server");return completerIdentites(admin,data.lignes);});
