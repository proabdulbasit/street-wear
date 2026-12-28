import { clientServeur } from "@/lib/backend.server";
import type { z } from "zod";
import type { sauvegardeAccueil } from "@/lib/accueil-editeur";
export async function enregistrerAccueil(admin:string,d:z.infer<typeof sauvegardeAccueil>) {
  const {data,error}=await clientServeur().rpc("accueil_enregistrer",{p_admin:admin,p_bulles:d.bulles,p_packs:d.packs,p_supprimees:d.supprimees});
  if(error)throw new Error("L’accueil n’a pas pu être enregistré. Tes changements sont conservés, réessaie.");
  if(data!=="ok")throw new Error(data==="interdit"?"Reconnecte-toi avec ton compte administrateur.":"Vérifie les champs de l’accueil.");
  return {etat:"ok" as const};
}
