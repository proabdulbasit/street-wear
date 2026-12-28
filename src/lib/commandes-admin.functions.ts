import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { jetonAdmin } from "@/lib/admin-jeton";
import { NOMS_ACTIONS } from "@/lib/commandes-admin";
import {
  adminDeLaRequete,
  changerStatut,
  modifierCommande,
  supprimerCommandes,
  type ReponseModification,
  type ReponseStatut,
} from "@/lib/commandes-admin.server";
import { MAX_LIGNES_PANIER, MAX_PAR_LIGNE } from "@/lib/panier";

/** Valider, refuser, livrer, annuler une commande, ou revenir sur une validation toute récente. */
export const changerStatutCommande = createServerFn({ method: "POST" })
  .middleware([jetonAdmin])
  .inputValidator((d) => z.object({ id: z.uuid(), action: z.enum(NOMS_ACTIONS) }).parse(d))
  .handler(async ({ data }): Promise<ReponseStatut> => {
    const admin = await adminDeLaRequete();
    if (!admin) return { etat: "interdit", statut: null, manques: [] };
    return changerStatut(admin, data.id, data.action);
  });

const modification = z.object({
  id: z.uuid(),
  version: z.number().int().min(1),
  lignes: z
    .array(
      z.object({
        ligneId: z.uuid().nullable(),
        produitId: z.uuid().nullable(),
        taille: z.string().min(1).max(12),
        quantite: z.number().int().min(1).max(MAX_PAR_LIGNE),
      }),
    )
    .min(1)
    .max(MAX_LIGNES_PANIER),
  totalCentimes: z.number().int().min(0).max(1_000_000_000),
});

/** Remplace les articles d'une commande : le serveur recalcule pack, code et total, la base ajuste le stock. */
export const modifierLaCommande = createServerFn({ method: "POST" })
  .middleware([jetonAdmin])
  .inputValidator((d) => modification.parse(d))
  .handler(async ({ data }): Promise<ReponseModification> => {
    const admin = await adminDeLaRequete();
    if (!admin) return { etat: "interdit" };
    return modifierCommande(admin, data);
  });

/** Suppression définitive d'une ou plusieurs commandes. Le stock ne change pas. */
export const supprimerLesCommandes = createServerFn({ method: "POST" })
  .middleware([jetonAdmin])
  .inputValidator((d) => z.object({ ids: z.array(z.uuid()).min(1).max(200) }).parse(d))
  .handler(async ({ data }): Promise<{ etat: "ok"; nombre: number } | { etat: "interdit" }> => {
    const admin = await adminDeLaRequete();
    if (!admin) return { etat: "interdit" };
    const nombre = await supprimerCommandes(admin, data.ids);
    return nombre === null ? { etat: "interdit" } : { etat: "ok", nombre };
  });
