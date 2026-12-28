import { createServerFn } from "@tanstack/react-start";
import { jetonAdmin } from "@/lib/admin-jeton";
import { sauvegardeAccueil } from "@/lib/accueil-editeur";
import { adminDeLaRequete } from "@/lib/commandes-admin.server";
import { enregistrerAccueil } from "@/lib/accueil-admin.server";
export const enregistrerToutAccueil = createServerFn({method:"POST"}).middleware([jetonAdmin]).inputValidator(d=>sauvegardeAccueil.parse(d)).handler(async({data})=>{const admin=await adminDeLaRequete();if(!admin)throw new Error("Reconnecte-toi avec ton compte administrateur.");return enregistrerAccueil(admin,data);});
