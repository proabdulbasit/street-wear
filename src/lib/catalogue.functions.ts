import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import {
  MAX_RESULTATS_RECHERCHE,
  categorieParCode,
  chercherCatalogue,
  facettesDe,
  filtrerCatalogue,
  pageDe,
  versCarte,
} from "@/lib/catalogue";
import { lireCatalogue, lireCategories, lireSite } from "@/lib/catalogue.server";

const code = z.string().max(8);
const filtres = z.object({
  cat: code,
  t: z.array(z.string().max(12)).max(40),
  m: z.array(z.string().max(40)).max(40),
});

/** Nom, couleurs, langue, catégories actives et textes du site. */
export const chargerSite = createServerFn({ method: "GET" }).inputValidator(d=>z.object({langue:z.enum(["fr","nl","en"])}).optional().parse(d)).handler(async ({data}) =>
  lireSite(getRequestHeader("cookie") ?? "",data?.langue),
);

/** Une page de 12 produits visibles et en stock, pour une catégorie et des filtres. */
export const listerCatalogue = createServerFn({ method: "GET" })
  .inputValidator((d) => filtres.extend({ page: z.number().int().min(0).max(100000) }).parse(d))
  .handler(async ({ data }) => {
    const categories = await lireCategories();
    const categorie = categorieParCode(categories,data.cat);
    if(data.cat && !categorie) return {produits:[],total:0,suivante:null};
    const lignes = await lireCatalogue({...(categorie?{categorieId:categorie.id}:{}),marques:categorie?data.m.filter(m=>z.uuid().safeParse(m).success):[],tailles:categorie&&categorie.typeTaille!=="unique"?data.t:[]});
    return pageDe(filtrerCatalogue(lignes, categories, data), categories, data.page);
  });

/** Tailles et modèles en stock dans une catégorie. */
export const facettesCatalogue = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ cat: code }).parse(d))
  .handler(async ({ data }) => {
    const [lignes, categories] = await Promise.all([lireCatalogue(), lireCategories()]);
    return facettesDe(lignes, categorieParCode(categories, data.cat));
  });

/** Recherche par nom, modèle ou référence, parmi les produits visibles et en stock. */
export const chercherDansCatalogue = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ q: z.string().max(60) }).parse(d))
  .handler(async ({ data }) => {
    const [lignes, categories] = await Promise.all([lireCatalogue(), lireCategories()]);
    const trouves = chercherCatalogue(lignes, data.q);
    return {
      total: trouves.length,
      produits: trouves.slice(0, MAX_RESULTATS_RECHERCHE).map((l) => versCarte(l, categories)),
    };
  });

export const chargerTextesSecours=createServerFn({method:"GET"}).inputValidator(d=>z.object({langue:z.enum(["fr","nl","en"])}).parse(d)).handler(async({data})=>{const {textesDeSecours}=await import("./textes-secours");return textesDeSecours(data.langue);});
