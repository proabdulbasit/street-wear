// Lectures des commandes pour le panel, avec les droits de la personne connectée : sans ligne dans
// `admins`, la base ne renvoie rien. Les écritures passent toutes par le serveur (`commandes-admin.functions`).
import type { Categorie } from "@/components/admin/donnees";
import { supabase } from "@/lib/backend-panel";
import {
  FILTRES,
  lireCode,
  lireRegles,
  motsDeRecherche,
  packsObtenus,
  statutValide,
  type FiltreCommandes,
  type ReglePack,
  type Statut,
} from "@/lib/commandes-admin";
import type { CodePromo } from "@/lib/panier";

export const PAGE_COMMANDES = 20;
export const CLE_COMMANDES = ["admin", "commandes"] as const;
export const CLE_A_VALIDER = ["admin", "commandes-a-valider"] as const;

const ARTICLES =
  "commande_articles(id, produit_id, nom, reference, taille, prix_centimes, quantite, photo, ordre)";
const CARTE = `id, numero, statut, prenom, mode, ville, total, langue, cree_le, ${ARTICLES}`;

export type ArticleCommande = {
  id: string;
  produitId: string | null;
  nom: string;
  reference: string;
  taille: string;
  prixCentimes: number;
  quantite: number;
  photo: string | null;
};

export type CarteCommande = {
  id: string;
  numero: number;
  statut: Statut;
  prenom: string;
  mode: "retrait" | "livraison";
  ville: string | null;
  totalCentimes: number;
  langue: string;
  creeLe: string;
  articles: ArticleCommande[];
};

export type DetailCommande = CarteCommande & {
  codePostal?:string|null;
  version: number;
  precision: string;
  sousTotalCentimes: number;
  remisePackCentimes: number;
  packs: { nom: string; fois: number; remiseCentimes: number }[];
  code: string | null;
  remiseCodeCentimes: number;
  /** Règles copiées dans la commande, pour recalculer si elle est modifiée. */
  regles: ReglePack[];
  codeRegle: CodePromo | null;
  /** Stock du moment, par « produit:taille ». */
  stocks: Record<string, number>;
  /** Catégorie des produits encore au catalogue. */
  categories: Record<string, string>;
  /** Tailles propres à chaque produit, y compris celles absentes de sa catégorie. */
  taillesProduits: Record<string, string[]>;
};

function erreur(message: string): never {
  throw new Error(message);
}

type LigneArticle = {
  id: string;
  produit_id: string | null;
  nom: string;
  reference: string;
  taille: string;
  prix_centimes: number;
  quantite: number;
  photo: string | null;
  ordre: number;
};

function versArticles(lignes: LigneArticle[]): ArticleCommande[] {
  return [...lignes]
    .sort((a, b) => a.ordre - b.ordre)
    .map((a) => ({
      id: a.id,
      produitId: a.produit_id,
      nom: a.nom,
      reference: a.reference,
      taille: a.taille,
      prixCentimes: a.prix_centimes,
      quantite: a.quantite,
      photo: a.photo && a.photo !== "" ? a.photo : null,
    }));
}

export function cleStock(produitId: string, taille: string): string {
  return `${produitId}:${taille}`;
}

/** La taille à afficher ; null pour un article sans choix de taille (un sac). */
export function tailleAffichee(
  article: { reference: string; taille: string },
  categories: readonly Categorie[],
): string | null {
  const categorie = categories.find((c) => c.prefixe === article.reference.split("-")[0]);
  return categorie?.type_taille === "unique" || article.taille === "UNIQUE" ? null : article.taille;
}

/**
 * Sans recherche : les commandes du filtre, la plus récente en haut.
 * Avec une recherche (numéro, prénom ou produit) : toutes les commandes, quel que soit leur statut.
 */
export async function chargerCommandes(
  filtre: FiltreCommandes,
  recherche: string,
  page: number,
): Promise<CarteCommande[]> {
  const { mots, numero } = motsDeRecherche(recherche);
  let requete = supabase.from("commandes").select(CARTE);
  if (mots === "") {
    const statuts = FILTRES.find((f) => f.cle === filtre)?.statuts ?? ["a_valider"];
    requete = requete.in("statut", [...statuts]);
  } else {
    const articles = await supabase
      .from("commande_articles")
      .select("commande_id")
      .or(`nom.ilike.%${mots}%,reference.ilike.%${mots}%`)
      .limit(300);
    if (articles.error) erreur("Les commandes n'ont pas pu être chargées.");
    const ids = [...new Set(articles.data.map((a) => a.commande_id))].slice(0, 100);
    const conditions = [`prenom.ilike.%${mots}%`];
    if (numero !== null) conditions.push(`numero.eq.${numero}`);
    if (ids.length > 0) conditions.push(`id.in.(${ids.join(",")})`);
    requete = requete.or(conditions.join(","));
  }
  const debut = page * PAGE_COMMANDES;
  const { data, error } = await requete
    .order("cree_le", { ascending: false })
    .order("id")
    .range(debut, debut + PAGE_COMMANDES - 1);
  if (error) erreur("Les commandes n'ont pas pu être chargées.");
  return data.map((c) => ({
    id: c.id,
    numero: c.numero,
    statut: statutValide(c.statut),
    prenom: c.prenom,
    mode: c.mode === "livraison" ? "livraison" : "retrait",
    ville: c.ville,
    totalCentimes: c.total,
    langue: c.langue,
    creeLe: c.cree_le,
    articles: versArticles(c.commande_articles),
  }));
}

/** Une commande avec le stock du moment de chacun de ses articles ; null si elle n'existe plus. */
export async function chargerCommande(id: string): Promise<DetailCommande | null> {
  const { data: c, error } = await supabase
    .from("commandes")
    .select(
      `id, numero, statut, prenom, mode, ville, code_postal, precision, langue, sous_total, remise_pack, pack_copie, packs_regles, code, code_copie, remise_code, total, cree_le, version, ${ARTICLES}`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) erreur("Cette commande n'a pas pu être chargée.");
  if (!c) return null;
  const articles = versArticles(c.commande_articles);
  const ids = [...new Set(articles.flatMap((a) => (a.produitId ? [a.produitId] : [])))];
  const stocks: Record<string, number> = {};
  const categories: Record<string, string> = {};
  const taillesProduits: Record<string, string[]> = {};
  if (ids.length > 0) {
    const [produits, lignes] = await Promise.all([
      supabase.from("produits").select("id, categorie_id, tailles").in("id", ids),
      supabase.from("produit_stocks").select("produit_id, taille, quantite").in("produit_id", ids),
    ]);
    if (produits.error || lignes.error) erreur("Le stock n'a pas pu être chargé.");
    for (const p of produits.data) { categories[p.id] = p.categorie_id; taillesProduits[p.id] = p.tailles ?? []; }
    for (const s of lignes.data) stocks[cleStock(s.produit_id, s.taille)] = s.quantite;
  }
  return {
    id: c.id,
    numero: c.numero,
    statut: statutValide(c.statut),
    prenom: c.prenom,
    mode: c.mode === "livraison" ? "livraison" : "retrait",
    ville: c.ville,
    totalCentimes: c.total,
    langue: c.langue,
    creeLe: c.cree_le,
    articles,
    codePostal:c.mode==="livraison"?c.code_postal:null,
    version: c.version,
    precision: c.precision ?? "",
    sousTotalCentimes: c.sous_total,
    remisePackCentimes: c.remise_pack,
    packs: packsObtenus(c.pack_copie),
    code: c.code && c.code !== "" ? c.code : null,
    remiseCodeCentimes: c.remise_code,
    regles: lireRegles(c.packs_regles, c.pack_copie),
    codeRegle: lireCode(c.code_copie),
    stocks,
    categories,
    taillesProduits,
  };
}
