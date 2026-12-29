import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { lireCatalogue, lireSite } from "@/lib/catalogue.server";

/** Nom, couleurs, langue, catégories actives et textes du site. */
export const chargerSite = createServerFn({ method: "GET" }).inputValidator(d=>z.object({langue:z.enum(["fr","nl","en"])}).optional().parse(d)).handler(async ({data}) =>
  lireSite(getRequestHeader("cookie") ?? "",data?.langue),
);

/** Tous les produits visibles et en stock, les plus récents d'abord : chargés une seule fois. */
export const chargerCatalogue = createServerFn({ method: "GET" }).handler(() => lireCatalogue());

export const chargerTextesSecours=createServerFn({method:"GET"}).inputValidator(d=>z.object({langue:z.enum(["fr","nl","en"])}).parse(d)).handler(async({data})=>{const {textesDeSecours}=await import("./textes-secours");return textesDeSecours(data.langue);});
