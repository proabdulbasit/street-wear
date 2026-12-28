import { getRequestHeader } from "@tanstack/react-start/server";
import { lireSite } from "./catalogue.server";
import { createServerFn } from "@tanstack/react-start";

import { lireAccueil } from "@/lib/accueil.server";

/** Bulles de l'accueil : promos actives et jusqu'à trois catégories, avec leurs photos et leurs liens. */
export const chargerAccueil = createServerFn({ method: "GET" }).handler(async () => lireAccueil());

/** Une seule réponse publique pour l’ouverture de l’accueil. */
export const chargerAccueilSite=createServerFn({method:"GET"}).handler(async()=>{const [site,accueil]=await Promise.all([lireSite(getRequestHeader("cookie")??""),lireAccueil()]);return {site,accueil};});
