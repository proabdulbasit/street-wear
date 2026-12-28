import {nomProduit} from "@/lib/nom-produit";
// Lectures et écritures du panel. Elles passent par le client du backend, avec les droits
// de la personne connectée : sans ligne dans `admins`, la base ne renvoie et n'accepte rien.
import { supabase } from "@/lib/backend-panel";
import type { Tables } from "@/integrations/supabase/types";
import { retirerPhotos } from "@/lib/photos-envoi";

export type Categorie = Tables<"categories">;

export type LigneProduit = {
  id: string;
  reference: string;
  nom: string;
  categorie_id: string;
  prix_centimes: number;
  visible: boolean;
  ordre: number;
  photo: string | null;
  nombre_photos: number;
  stock_total: number;
  tailles: string[];
  stocks: Record<string, number>;
};

export type FiltreProduits = {
  categorie?: string;
  epuises?: boolean;
  bientot?: boolean;
  caches?: boolean;
};

/** Nombre de produits de chaque filtre, et seuil « bientôt épuisé » réglé dans la base. */
export type Compteurs = {
  categories: Record<string, number>;
  epuises: number;
  bientot: number;
  caches: number;
  seuil: number;
};

export const TAILLE_PAGE = 20;

function erreur(message: string): never {
  throw new Error(message);
}

function versStocks(valeur: unknown): Record<string, number> {
  const resultat: Record<string, number> = {};
  if (valeur && typeof valeur === "object" && !Array.isArray(valeur)) {
    for (const [taille, quantite] of Object.entries(valeur)) {
      if (typeof quantite === "number") resultat[taille] = quantite;
    }
  }
  return resultat;
}

export async function chargerCategories(): Promise<Categorie[]> {
  const { data, error } = await supabase.from("categories").select("*").order("ordre");
  if (error) erreur("Les catégories n'ont pas pu être chargées.");
  return data;
}

export async function compterCommandesAValider(): Promise<number> {
  const { count, error } = await supabase
    .from("commandes")
    .select("id", { count: "exact", head: true })
    .eq("statut", "a_valider");
  if (error) erreur("Le nombre de commandes n'a pas pu être chargé.");
  return count ?? 0;
}

export async function chargerProduits(
  filtre: FiltreProduits,
  recherche: string,
  page: number,
): Promise<LigneProduit[]> {
  let requete = supabase.from("produits_admin").select("*");
  if (filtre.categorie) requete = requete.eq("categorie_id", filtre.categorie);
  if (filtre.epuises) requete = requete.eq("stock_total", 0);
  if (filtre.bientot) requete = requete.eq("stock_bas", true);
  if (filtre.caches) requete = requete.eq("visible", false);
  // Les caractères qui ont un sens dans la requête sont retirés de la recherche.
  const mots = recherche.replace(/[%,()*\\"]/g, " ").trim();
  if (mots) requete = requete.or(`nom.ilike.%${mots}%,reference.ilike.%${mots}%`);
  const debut = page * TAILLE_PAGE;
  const { data, error } = await requete
    .order("ordre")
    .order("cree_le")
    .order("id")
    .range(debut, debut + TAILLE_PAGE - 1);
  if (error) erreur("Les produits n'ont pas pu être chargés.");
  const {data:identites,error:erreurIdentites}=await supabase.from("produits").select("id,nom,modele,marques(nom),categories(type_taille)").in("id",data.flatMap(p=>p.id?[p.id]:[]));
  if(erreurIdentites)erreur("Les produits n’ont pas pu être chargés.");
  const noms=new Map((identites??[]).map(p=>[p.id,nomProduit({nom:p.nom,modele:p.modele,marque:p.marques,chaussure:p.categories.type_taille==="pointures"})]));
  return data.map((ligne) => ({
    id: ligne.id ?? "",
    reference: ligne.reference ?? "",
    nom: noms.get(ligne.id??"") ?? ligne.nom ?? "",
    categorie_id: ligne.categorie_id ?? "",
    prix_centimes: ligne.prix_centimes ?? 0,
    visible: ligne.visible ?? false,
    ordre: ligne.ordre ?? 0,
    photo: ligne.photo,
    nombre_photos: ligne.nombre_photos ?? 0,
    stock_total: ligne.stock_total ?? 0,
    tailles: ligne.tailles ?? [],
    stocks: versStocks(ligne.stocks),
  }));
}

export async function chargerCompteurs(): Promise<Compteurs> {
  const { data, error } = await supabase.rpc("produits_compteurs");
  if (error) erreur("Les nombres de produits n'ont pas pu être chargés.");
  const o = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  const nombre = (valeur: unknown, secours = 0) => (typeof valeur === "number" ? valeur : secours);
  return {
    categories: versStocks(o["categories"]),
    epuises: nombre(o["epuises"]),
    bientot: nombre(o["bientot"]),
    caches: nombre(o["caches"]),
    seuil: nombre(o["seuil"], 1),
  };
}

/** Stock du moment d'un produit, lu juste avant de le modifier. */
export async function chargerStock(produitId: string): Promise<Record<string, number>> {
  const { data, error } = await supabase
    .from("produit_stocks")
    .select("taille, quantite")
    .eq("produit_id", produitId);
  if (error) erreur("Le stock n'a pas pu être chargé.");
  return Object.fromEntries(data.map((s) => [s.taille, s.quantite]));
}

export type FicheProduitDonnees = {
  id: string;
  reference: string;
  nom: string;
  categorie_id: string;
  modele: string;
  marque_id: string|null;
  prix_centimes: number;
  conseil_pointure: string;
  conseil_pointure_nl?: string;
  conseil_pointure_en?: string;
  visible: boolean;
  photos: string[];
  /** Photos affichées en entier sur la fiche ; les autres remplissent la zone. */
  entieres: string[];
  tailles: string[] | null;
  stocks: Record<string, number>;
};

export async function chargerProduit(id: string): Promise<FicheProduitDonnees> {
  const [produit, photos, stocks] = await Promise.all([
    supabase.from("produits").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("produit_photos")
      .select("chemin, ordre, id, affichage")
      .eq("produit_id", id)
      .order("ordre")
      .order("id"),
    supabase.from("produit_stocks").select("taille, quantite").eq("produit_id", id),
  ]);
  if (produit.error || photos.error || stocks.error || !produit.data) {
    erreur("Ce produit n'a pas pu être chargé.");
  }
  return {
    id: produit.data.id,
    reference: produit.data.reference,
    nom: produit.data.nom,
    categorie_id: produit.data.categorie_id,
    modele: produit.data.modele ?? "",
    marque_id:produit.data.marque_id,
    prix_centimes: produit.data.prix_centimes,
    conseil_pointure: produit.data.conseil_pointure ?? "",
    conseil_pointure_nl: produit.data.conseil_pointure_nl,
    conseil_pointure_en: produit.data.conseil_pointure_en,
    visible: produit.data.visible,
    photos: photos.data.map((p) => p.chemin),
    entieres: photos.data.filter((p) => p.affichage === "entiere").map((p) => p.chemin),
    tailles: produit.data.tailles,
    stocks: Object.fromEntries(stocks.data.map((s) => [s.taille, s.quantite])),
  };
}

export async function chargerModeles(categorieId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("produits")
    .select("modele")
    .eq("categorie_id", categorieId)
    .not("modele", "is", null)
    .limit(500);
  if (error) return [];
  return [...new Set(data.map((p) => p.modele ?? "").filter((m) => m !== ""))].sort();
}

async function prochainOrdre(categorieId: string): Promise<number> {
  const { data } = await supabase
    .from("produits")
    .select("ordre")
    .eq("categorie_id", categorieId)
    .order("ordre", { ascending: false })
    .limit(1);
  return (data?.[0]?.ordre ?? 0) + 1;
}

/** Retire du stockage les photos qui ne servent plus ; la base garde celles encore utilisées. */
export async function retirerFichiers(chemins: string[]): Promise<void> {
  await retirerPhotos(chemins);
}

export async function changerVisible(id: string, visible: boolean): Promise<void> {
  const { data, error } = await supabase
    .from("produits")
    .update({ visible })
    .eq("id", id)
    .select("id");
  // La base refuse d'afficher un produit sans photo, sans titre ou sans prix.
  if (error?.code === "23514") erreur("Pour l'afficher : une photo, un titre et un prix.");
  if (error || data.length === 0) erreur("Le changement n'a pas pu être enregistré.");
}

/** Copie le titre, la catégorie, le prix, le modèle et le conseil. Ni photos ni stock, et caché. */
export async function dupliquerProduit(id: string): Promise<string> {
  const { data: source, error } = await supabase
    .from("produits")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error || !source) erreur("Ce produit n'a pas pu être dupliqué.");
  const ordre = await prochainOrdre(source.categorie_id);
  const copie = await supabase
    .from("produits")
    .insert({
      reference: "",
      nom: source.nom,
      categorie_id: source.categorie_id,
      prix_centimes: source.prix_centimes,
      modele: source.modele,
      marque_id: source.marque_id,
      conseil_pointure: source.conseil_pointure,
      visible: false,
      ordre,
    })
    .select("id")
    .single();
  if (copie.error) erreur("Ce produit n'a pas pu être dupliqué.");
  return copie.data.id;
}

/** Écrit l'ordre d'affichage d'une liste déjà triée : 1, 2, 3… */
export async function enregistrerOrdre(lignes: { id: string; ordre: number }[]): Promise<void> {
  const changements = lignes
    .map((ligne, index) => ({ id: ligne.id, ordre: index + 1, ancien: ligne.ordre }))
    .filter((ligne) => ligne.ordre !== ligne.ancien);
  const resultats = await Promise.all(
    changements.map((c) => supabase.from("produits").update({ ordre: c.ordre }).eq("id", c.id)),
  );
  if (resultats.some((r) => r.error)) erreur("L'ordre n'a pas pu être enregistré.");
}

/** Copie d'un objet sans certaines clés (les champs facultatifs ne reçoivent jamais « undefined »). */
export function sans<T extends object, K extends keyof T>(objet: T, ...cles: K[]): Omit<T, K> {
  const copie = { ...objet };
  for (const cle of cles) delete copie[cle];
  return copie;
}

/** Numéro WhatsApp qui reçoit les commandes : chiffres seulement, format international ; vide s'il n'est pas réglé. */
export async function chargerNumeroWhatsapp(): Promise<string> {
  const { data, error } = await supabase.from("reglages").select("numero_whatsapp").maybeSingle();
  if (error) erreur("Le numéro WhatsApp n'a pas pu être chargé.");
  return data?.numero_whatsapp ?? "";
}

export async function enregistrerNumeroWhatsapp(numero: string): Promise<void> {
  const { data, error } = await supabase
    .from("reglages")
    .update({ numero_whatsapp: numero })
    .eq("id", true)
    .select("id");
  if (error || data.length === 0) erreur("Le numéro WhatsApp n'a pas pu être enregistré.");
}
