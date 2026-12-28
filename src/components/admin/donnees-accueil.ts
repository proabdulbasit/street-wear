import { lireVisuels, type VisuelsBulle } from "@/lib/accueil-editeur";
// Lectures et écritures de l'onglet Accueil du panel : packs et bulles.
// Comme le reste du panel, elles passent par le backend avec les droits de l'admin connecté.
import { retirerFichiers, type Categorie } from "@/components/admin/donnees";
import { supabase } from "@/lib/backend-panel";

export type LignePackAdmin = {
  categorie_id: string;
  quantite: number;
  produits_autorises: string[];
};
export type PackAdmin = {
  id: string;
  nom: string;
  reglages_barre?: unknown;
  accroche: string;
  prix_centimes: number;
  actif: boolean;
  debut: string | null;
  fin: string | null;
  afficher_bulle: boolean;
  afficher_panier: boolean;
  ordre: number;
  lignes: LignePackAdmin[];
};
export type PhotoBulleAdmin = {
  chemin: string;
  place: string;
  centre_x: number;
  centre_y: number;
  zoom: number;
  largeur: number | null;
  hauteur: number | null;
};
export type BulleAdmin = {
  id: string;
  type: "promo" | "categorie";
  pack_id: string | null;
  categorie_id: string | null;
  titre: string;
  titre_nl: string;
  titre_en: string;
  sous_titre: string;
  sous_titre_nl: string;
  sous_titre_en: string;
  prix_centimes: number | null;
  couleur: string;
  type_photo: "sans_fond" | "decor";
  lien: string;
  actif: boolean;
  ordre: number;
  photos: PhotoBulleAdmin[];
  reglages_visuels?: VisuelsBulle;
};
export type ProduitCourt = {
  id: string;
  reference: string;
  nom: string;
  categorie_id: string;
  prix_centimes: number;
  visible: boolean;
};
export type AccueilAdmin = {
  packs: PackAdmin[];
  bulles: BulleAdmin[];
  categories: Categorie[];
  produits: ProduitCourt[];
};

function erreur(message: string): never {
  throw new Error(message);
}

export async function chargerAccueilAdmin(): Promise<AccueilAdmin> {
  const [packs, bulles, categories, produits] = await Promise.all([
    supabase
      .from("packs")
      .select("*, pack_lignes(categorie_id, quantite, produits_autorises, ordre)")
      .order("ordre"),
    supabase
      .from("bulles")
      .select("*, bulle_photos(chemin, place, centre_x, centre_y, zoom, largeur, hauteur, ordre)")
      .order("ordre"),
    supabase.from("categories").select("*").order("ordre"),
    supabase
      .from("produits")
      .select("id, reference, nom, categorie_id, prix_centimes, visible")
      .order("ordre")
      .limit(1000),
  ]);
  if (packs.error || bulles.error || categories.error || produits.error) {
    erreur("L'accueil n'a pas pu être chargé.");
  }
  return {
    packs: packs.data.map(({ pack_lignes, ...p }) => ({
      ...p,
      lignes: [...pack_lignes]
        .sort((a, b) => a.ordre - b.ordre)
        .map(({ categorie_id, quantite, produits_autorises }) => ({
          categorie_id,
          quantite,
          produits_autorises,
        })),
    })),
    bulles: bulles.data.map(({ bulle_photos, ...b }) => ({
      reglages_visuels: lireVisuels(b.reglages_visuels),
      id: b.id,
      type: b.type === "categorie" ? "categorie" : "promo",
      pack_id: b.pack_id,
      categorie_id: b.categorie_id,
      titre: b.titre,
      titre_nl: b.titre_nl,
      titre_en: b.titre_en,
      sous_titre: b.sous_titre ?? "",
      sous_titre_nl: b.sous_titre_nl,
      sous_titre_en: b.sous_titre_en,
      prix_centimes: b.prix_centimes,
      couleur: b.couleur,
      type_photo: b.type_photo === "decor" ? "decor" : "sans_fond",
      lien: b.lien ?? "",
      actif: b.actif,
      ordre: b.ordre,
      photos: [...bulle_photos]
        .sort((x, y) => x.ordre - y.ordre)
        .map(({ ordre: _ordre, ...photo }) => photo),
    })),
    categories: categories.data,
    produits: produits.data,
  };
}

export type EnregistrementPack = Omit<PackAdmin, "id" | "ordre"> & { id?: string };

export async function enregistrerPack(
  p: EnregistrementPack,
  ordreSuivant: number,
): Promise<string> {
  const champs = {
    nom: p.nom.trim(),
    accroche: p.accroche.trim(),
    prix_centimes: p.prix_centimes,
    actif: p.actif,
    debut: p.debut,
    fin: p.fin,
    afficher_bulle: p.afficher_bulle,
    afficher_panier: p.afficher_panier,
  };
  let id = p.id;
  if (id) {
    const { error } = await supabase
      .from("packs")
      .update(champs)
      .eq("id", id)
      .select("id")
      .single();
    if (error) erreur("Le pack n'a pas pu être enregistré.");
  } else {
    const { data, error } = await supabase
      .from("packs")
      .insert({ ...champs, ordre: ordreSuivant })
      .select("id")
      .single();
    if (error) erreur("Le pack n'a pas pu être créé.");
    id = data.id;
  }
  const retrait = await supabase.from("pack_lignes").delete().eq("pack_id", id);
  if (retrait.error) erreur("Le contenu du pack n'a pas pu être enregistré.");
  if (p.lignes.length > 0) {
    const ajout = await supabase
      .from("pack_lignes")
      .insert(p.lignes.map((ligne, rang) => ({ ...ligne, pack_id: id, ordre: rang + 1 })));
    if (ajout.error) erreur("Le contenu du pack n'a pas pu être enregistré.");
  }
  return id;
}

export async function basculerPack(id: string, actif: boolean): Promise<void> {
  const { error } = await supabase
    .from("packs")
    .update({ actif })
    .eq("id", id)
    .select("id")
    .single();
  if (error) erreur("Le changement n'a pas pu être enregistré.");
}

/** Supprime le pack. Sa bulle reste, comme une promo ordinaire, mais elle est coupée. */
export async function supprimerPack(id: string): Promise<void> {
  const bulles = await supabase.from("bulles").update({ actif: false }).eq("pack_id", id);
  if (bulles.error) erreur("Ce pack n'a pas pu être supprimé.");
  const { error } = await supabase.from("packs").delete().eq("id", id).select("id").single();
  if (error) erreur("Ce pack n'a pas pu être supprimé.");
}

export type EnregistrementBulle = Omit<BulleAdmin, "id" | "ordre"> & { id?: string };

export async function enregistrerBulle(
  b: EnregistrementBulle,
  ordreSuivant: number,
): Promise<string> {
  const champs = {
    type: b.type,
    pack_id: b.type === "promo" ? b.pack_id : null,
    categorie_id: b.type === "categorie" ? b.categorie_id : null,
    titre: b.titre.trim(),
    titre_nl: b.titre_nl.trim(),
    titre_en: b.titre_en.trim(),
    sous_titre: b.sous_titre.trim() || null,
    sous_titre_nl: b.sous_titre_nl.trim(),
    sous_titre_en: b.sous_titre_en.trim(),
    prix_centimes: b.type === "promo" && !b.pack_id ? b.prix_centimes : null,
    couleur: b.couleur,
    type_photo: b.type_photo,
    lien: b.type === "promo" && !b.pack_id ? b.lien || null : null,
    actif: b.actif,
  };
  let id = b.id;
  const anciennes = id
    ? await supabase.from("bulle_photos").select("chemin").eq("bulle_id", id)
    : null;
  if (id) {
    const { error } = await supabase
      .from("bulles")
      .update(champs)
      .eq("id", id)
      .select("id")
      .single();
    if (error) erreur("La bulle n'a pas pu être enregistrée.");
    // Les photos ne sont remplacées qu'après confirmation de la bulle.
    const retrait = await supabase.from("bulle_photos").delete().eq("bulle_id", id);
    if (retrait.error) erreur("Les photos n'ont pas pu être enregistrées.");
  } else {
    const { data, error } = await supabase
      .from("bulles")
      .insert({ ...champs, ordre: ordreSuivant })
      .select("id")
      .single();
    if (error) erreur("La bulle n'a pas pu être créée.");
    id = data.id;
  }
  const photos = b.photos.slice(0, b.type_photo === "decor" ? 1 : 3);
  // Une par une : la base compte les photos déjà en place avant d'en accepter une autre.
  for (const [rang, photo] of photos.entries()) {
    const ajout = await supabase
      .from("bulle_photos")
      .insert({ ...photo, bulle_id: id, ordre: rang + 1 });
    if (ajout.error) erreur("Les photos n'ont pas pu être enregistrées.");
  }
  await retirerFichiers(
    (anciennes?.data ?? []).map((a) => a.chemin).filter((c) => !photos.some((p) => p.chemin === c)),
  );
  return id;
}

export async function basculerBulle(id: string, actif: boolean): Promise<void> {
  const { error } = await supabase
    .from("bulles")
    .update({ actif })
    .eq("id", id)
    .select("id")
    .single();
  if (error) erreur("Le changement n'a pas pu être enregistré.");
}

export async function supprimerBulle(id: string): Promise<void> {
  const photos = await supabase.from("bulle_photos").select("chemin").eq("bulle_id", id);
  const { error } = await supabase.from("bulles").delete().eq("id", id).select("id").single();
  if (error) erreur("Cette bulle n'a pas pu être supprimée.");
  await retirerFichiers((photos.data ?? []).map((p) => p.chemin));
}

/** Écrit l'ordre d'une liste de bulles déjà triée : 1, 2, 3… */
export async function ordonnerBulles(identifiants: string[]): Promise<void> {
  const resultats = await Promise.all(
    identifiants.map((id, rang) =>
      supabase
        .from("bulles")
        .update({ ordre: rang + 1 })
        .eq("id", id)
        .select("id")
        .single(),
    ),
  );
  if (resultats.some((r) => r.error)) erreur("L'ordre n'a pas pu être enregistré.");
}
