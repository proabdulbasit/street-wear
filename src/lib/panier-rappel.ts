import { motDe, plurielDe, sansArticle, type CategoriePublique, type Langue } from "@/lib/catalogue";
import { centimesVersTexte } from "@/lib/produits";

/** Rappel de la fenêtre de choix : le nombre et le prix viennent de la promo, le mot de la catégorie. */
export function rappelPack({ langue, categorie, manque, objectif, prixCentimes }: {
  langue: Langue;
  categorie: CategoriePublique;
  manque: number;
  objectif: number;
  prixCentimes: number;
}): string {
  const mot = manque === 1 ? sansArticle(motDe(categorie, langue)) : plurielDe(categorie, langue);
  const prix = centimesVersTexte(prixCentimes);
  if (langue === "nl") return `Nog ${manque} ${mot} · € ${prix} voor ${objectif}`;
  if (langue === "en") return `${manque} more ${mot} · €${prix} for ${objectif}`;
  return `Encore ${manque} ${mot} · ${prix} € les ${objectif}`;
}
