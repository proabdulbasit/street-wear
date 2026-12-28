import { CHEMIN_PHOTO_VALIDE } from "@/lib/photos";
import { ligneRestreinte } from "@/lib/promos";
import { lireVisuels, type VisuelsBulle } from "@/lib/accueil-editeur";
// Règles de l'accueil et des bulles, sans accès au backend : utilisables partout et testées.

/** Trois teintes par couleur de bulle : lumière du décor, fond, couleur vive. */
export const COULEURS_BULLE = {
  bleu: ["#0b4a5e", "#06151b", "#07a9d7"],
  jaune_fluo: ["#4c5a12", "#12150a", "#dfff3f"],
  bleu_nuit: ["#1f4a86", "#081120", "#5aa2ff"],
  bordeaux: ["#7a2436", "#1b070d", "#ff8a78"],
  vert: ["#1d5c46", "#06170f", "#67e0a8"],
  violet: ["#3b2f7d", "#0e0b20", "#8f7bff"],
  noir: ["#3a3a40", "#0b0b0d", "#c9c9d2"],
  sable: ["#8a6f45", "#1a1409", "#f0d9a8"],
} as const satisfies Record<string, readonly [lumiere: string, fond: string, vive: string]>;
export type CouleurBulle = keyof typeof COULEURS_BULLE;

export const PLACES_PHOTO = ["gauche", "droite", "devant"] as const;
export type PlacePhoto = (typeof PLACES_PHOTO)[number];
export type TypePhoto = "sans_fond" | "decor";
export const MAX_BULLES_CATEGORIES = 3;
/** Sous cette largeur, une photo de bulle risque d'être floue. */
export const LARGEUR_PHOTO_CONSEILLEE = 1000;

export type PhotoBulle = {
  chemin: string;
  place: PlacePhoto;
  /** Point touché sur l'article, de 0 à 1 dans la photo. */
  x: number;
  y: number;
  zoom: number;
  /** Largeur divisée par hauteur. */
  ratio: number;
  largeur?:number;
  hauteur?:number;
};

/** Où mène une bulle : toujours le catalogue, sur une catégorie, un pack ou un produit. */
export type LienBulle = { cat?: string; pack?: string; p?: string };

export type BullePublique = {
  id: string;
  titre: string;
  titreNl: string;
  titreEn: string;
  sousTitre: string;
  sousTitreNl: string;
  sousTitreEn: string;
  prixCentimes: number | null;
  couleur: CouleurBulle;
  typePhoto: TypePhoto;
  photos: PhotoBulle[];
  lien: LienBulle;
  reglages?: VisuelsBulle;
};

export type AccueilPublic = { promos: BullePublique[]; categories: BullePublique[] };

/** Lignes telles que la base les donne. */
export type LigneBulle = {
  id: string;
  type: string;
  pack_id: string | null;
  categorie_id: string | null;
  titre: string;
  titre_nl: string;
  titre_en: string;
  sous_titre: string | null;
  sous_titre_nl: string;
  sous_titre_en: string;
  prix_centimes: number | null;
  couleur: string;
  type_photo: string;
  lien: string | null;
  actif: boolean;
  ordre: number;
  reglages_visuels?: unknown;
  photos: {
    chemin: string;
    place: string;
    centre_x: number;
    centre_y: number;
    zoom: number;
    largeur: number | null;
    hauteur: number | null;
    ordre: number;
  }[];
};

export type LignePack = {
  id: string;
  prix_centimes: number;
  actif: boolean;
  debut: string | null;
  fin: string | null;
  afficher_bulle: boolean;
  lignes: { categorie_id: string; ordre: number }[];
};

const CHEMIN_PHOTO = CHEMIN_PHOTO_VALIDE;
const REFERENCE = /^[A-Z]{2,4}-\d{1,6}$/;
const RATIO_PAR_DEFAUT = 433 / 548;

function borne(valeur: number, mini: number, maxi: number): number {
  return Number.isFinite(valeur) ? Math.min(maxi, Math.max(mini, valeur)) : mini;
}

export function couleurValide(couleur: string): CouleurBulle {
  return couleur in COULEURS_BULLE ? (couleur as CouleurBulle) : "noir";
}

/** Un pack compte s'il est actif et si la date du moment est entre son début et sa fin. */
export function packEnCours(
  pack: { actif: boolean; debut: string | null; fin: string | null },
  maintenant: number,
): boolean {
  return (
    pack.actif &&
    (!pack.debut || Date.parse(pack.debut) <= maintenant) &&
    (!pack.fin || Date.parse(pack.fin) > maintenant)
  );
}

/** Lien choisi dans le panel : « cat:ch » ou « p:CH-001 ». Tout le reste mène au catalogue entier. */
export function lireLien(lien: string | null, codes: readonly string[]): LienBulle {
  const [genre, valeur = ""] = (lien ?? "").split(":");
  if (genre === "cat" && codes.includes(valeur)) return { cat: valeur };
  if (genre === "p" && REFERENCE.test(valeur)) return { p: valeur };
  return {};
}

function photosDe(bulle: LigneBulle, typePhoto: TypePhoto): PhotoBulle[] {
  const photos = bulle.photos
    .filter((p) => CHEMIN_PHOTO.test(p.chemin))
    .sort((a, b) => a.ordre - b.ordre)
    .map((p) => ({
      chemin: p.chemin,
      place: (PLACES_PHOTO as readonly string[]).includes(p.place) ? (p.place as PlacePhoto) : "devant",
      x: borne(p.centre_x / 100, 0, 1),
      y: borne(p.centre_y / 100, 0, 1),
      zoom: borne(p.zoom, 0.5, 3),
      ...(p.largeur&&p.hauteur?{largeur:p.largeur,hauteur:p.hauteur}:{}),
      ratio: p.largeur && p.hauteur ? borne(p.largeur / p.hauteur, 0.3, 3) : RATIO_PAR_DEFAUT,
    }));
  return photos.slice(0, typePhoto === "decor" ? 1 : 6);
}

/**
 * Bulles de l'accueil, dans l'ordre du panel.
 * - une bulle coupée ne sort pas ; couper un pack (ou le sortir de ses dates) cache aussi sa bulle ;
 * - une bulle de catégorie suit sa catégorie : inactive, elle disparaît ;
 * - trois bulles de catégories au plus.
 */
export function composerAccueil(
  bulles: readonly LigneBulle[],
  packs: readonly LignePack[],
  categories: readonly { id: string; code: string }[],
  maintenant: number,
): AccueilPublic {
  const codes = categories.map((c) => c.code);
  const codeDe = (id: string | null) => categories.find((c) => c.id === id)?.code;
  const promos: BullePublique[] = [];
  const cats: BullePublique[] = [];

  for (const b of [...bulles].sort((x, y) => x.ordre - y.ordre)) {
    if (!b.actif) continue;
    const typePhoto: TypePhoto = b.type_photo === "decor" ? "decor" : "sans_fond";
    const visuels = lireVisuels(b.reglages_visuels);
    const commun = {
      ...(Object.keys(visuels).length ? {reglages:visuels} : {}),
      id: b.id,
      titre: b.titre.trim(),
      titreNl: b.titre_nl.trim(),
      titreEn: b.titre_en.trim(),
      sousTitre: (b.sous_titre ?? "").trim(),
      sousTitreNl: b.sous_titre_nl.trim(),
      sousTitreEn: b.sous_titre_en.trim(),
      couleur: couleurValide(b.couleur),
      typePhoto,
      photos: photosDe(b, typePhoto),
    };
    if (b.type === "categorie") {
      const cat = codeDe(b.categorie_id);
      if (!cat || cats.length >= MAX_BULLES_CATEGORIES) continue;
      cats.push({ ...commun, prixCentimes: null, lien: { cat } });
      continue;
    }
    if (b.pack_id) {
      const pack = packs.find((p) => p.id === b.pack_id);
      if (!pack || !pack.afficher_bulle || !packEnCours(pack, maintenant)) continue;
      const ids = [...new Set(pack.lignes.map(l=>l.categorie_id))];
      const unique = ids.length===1 ? codeDe(ids[0]??null) : undefined;
      promos.push({
        ...commun,
        // Le prix affiché est toujours celui du pack.
        prixCentimes: pack.prix_centimes,
        lien: b.lien?.trim() ? lireLien(b.lien,codes) : { ...(unique ? { cat: unique } : {}), pack: pack.id },
      });
      continue;
    }
    promos.push({ ...commun, prixCentimes: b.prix_centimes, lien: lireLien(b.lien, codes) });
  }
  return { promos, categories: cats };
}

/** Place, taille et mouvement d'un article sans fond dans sa bulle. Largeur en % du plus petit côté. */
export type PlaceArticle = {
  chemin: string;
  x: number;
  y: number;
  l: number;
  r: number;
  z: number;
  prof: number;
  d: number;
  sol: number;
  loin: boolean;
};

const MOUVEMENT: Record<PlacePhoto, { z: number; prof: number; d: number }> = {
  gauche: { z: 2, prof: 8, d: 5 },
  droite: { z: 1, prof: 6, d: 7.1 },
  devant: { z: 3, prof: 14, d: 6.2 },
};
const PLACES_PROMO: Record<PlacePhoto, { x: number; y: number; l: number; r: number }> = {
  gauche: { x: 31, y: 35, l: 58, r: -7 },
  droite: { x: 69, y: 37, l: 45, r: 7 },
  devant: { x: 50, y: 41, l: 70, r: -8 },
};
const PLACES_CATEGORIE: Record<PlacePhoto, { x: number; y: number; l: number; r: number }> = {
  gauche: { x: 25, y: 37, l: 40, r: -9 },
  droite: { x: 77, y: 37, l: 40, r: 9 },
  devant: { x: 50, y: 44, l: 60, r: -3 },
};

/** Articles d'une bulle sans fond, de l'arrière vers l'avant d'arrivée : gauche, droite, devant. */
export function placerArticles(photos: readonly PhotoBulle[], promo: boolean): PlaceArticle[] {
  const devant = photos.some((p) => p.place === "devant");
  return PLACES_PHOTO.flatMap((place) => {
    const photo = photos.find((p) => p.place === place);
    if (!photo) return [];
    const mouvement = MOUVEMENT[place];
    return [
      {
        chemin: photo.chemin,
        ...(promo ? PLACES_PROMO : PLACES_CATEGORIE)[place],
        ...mouvement,
        sol: mouvement.z === 3 ? 80 : 73,
        // Dans une bulle de catégorie, les articles de côté restent en retrait derrière celui de devant.
        loin: !promo && devant && place !== "devant",
      },
    ];
  });
}

/** Mots du titre et lettres numérotées ; le dernier mot est en couleur vive s'il y en a plusieurs. */
export function decouperTitre(titre: string): { lettres: { lettre: string; i: number }[]; vif: boolean }[] {
  const mots = titre.trim().split(/\s+/).filter(Boolean);
  let i = 0;
  return mots.map((mot, rang) => ({
    lettres: [...mot].map((lettre) => ({ lettre, i: i++ })),
    vif: mots.length > 1 && rang === mots.length - 1,
  }));
}

/**
 * Remise d'exemple d'un pack avec les prix du moment : du panier le moins cher au plus cher
 * qu'on peut composer. Null si une ligne n'a aucun produit en vente.
 */
export function remiseExemple(
  lignes: readonly { categorieId: string; quantite: number; produits: readonly string[]; restreint?: boolean }[],
  produits: readonly { id: string; categorieId: string; prixCentimes: number }[],
  prixPack: number,
): { mini: number; maxi: number } | null {
  if (lignes.length === 0) return null;
  let bas = 0;
  let haut = 0;
  for (const ligne of lignes) {
    const prix = produits
      .filter(
        (p) => p.categorieId === ligne.categorieId && (!ligneRestreinte(ligne) || ligne.produits.includes(p.id)),
      )
      .map((p) => p.prixCentimes);
    if (prix.length === 0) return null;
    bas += Math.min(...prix) * ligne.quantite;
    haut += Math.max(...prix) * ligne.quantite;
  }
  return { mini: Math.max(0, bas - prixPack), maxi: Math.max(0, haut - prixPack) };
}
