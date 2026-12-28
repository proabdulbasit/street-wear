/** Espace de stockage privé des photos envoyées depuis le panel. */
export const ESPACE_PHOTOS = "photos";

/** Espace privé des photos d'origine, réservé à l'admin : jamais servi au public. */
export const ESPACE_ORIGINAUX = "originaux";

/** Anciennes photos et photos des bulles : deux copies, plus grand côté de 600 et 1400 px. */
export const TAILLES_PHOTO = [600, 1400] as const;
export type TaillePhoto = (typeof TAILLES_PHOTO)[number];

/** Photos nettes des produits : trois copies, larges de 480, 960 et 1600 px au plus. */
export const LARGEURS_NETTES = [480, 960, 1600] as const;

/** Sous cette largeur, une photo de produit risque d'être floue sur un grand écran. */
export const LARGEUR_MIN_NETTE = 1000;

/** Extensions possibles d'une photo d'origine gardée dans l'espace réservé. */
export const EXTENSIONS_ORIGINAL = ["jpg", "png", "webp", "heic", "heif"] as const;

/** Nom et extension concordent : aucun chemin arbitraire, ni original servi au public. */
export const NOM_PHOTO_VALIDE = /^[0-9a-f]{32}(?:(_(600|1400)|n_(480|960|1600))\.webp|j_(600|1400)\.jpg|p_(600|1400)\.png|nj_(480|960|1600)\.jpg|np_(480|960|1600)\.png)$/;

/** « n » désigne les trois copies ; « j »/« p » les formats JPEG/PNG de secours. */
export const CHEMIN_PHOTO_VALIDE = /^[0-9a-f]{32}n?[jp]?$/;

/** Les anciens chemins WebP restent inchangés. */
export function estNette(chemin: string): boolean {
  return /^[0-9a-f]{32}n[jp]?$/.test(chemin);
}

export function cheminFormat(chemin: string, type: string): string {
  if (type === "image/webp") return chemin;
  if (type === "image/jpeg") return `${chemin}j`;
  if (type === "image/png") return `${chemin}p`;
  throw new Error("Format photo invalide.");
}

export function typeFichierPhoto(nom: string): string {
  return nom.endsWith(".jpg") ? "image/jpeg" : nom.endsWith(".png") ? "image/png" : "image/webp";
}

/** Les copies qui existent pour ce chemin. */
export function largeursPhoto(chemin: string): readonly number[] {
  return estNette(chemin) ? LARGEURS_NETTES : TAILLES_PHOTO;
}

/** Dimensions finales : le plus grand côté tient dans `max`, sans jamais agrandir. */
export function dimensionsCible(largeur: number, hauteur: number, max: number) {
  const plusGrand = Math.max(largeur, hauteur);
  if (plusGrand <= max) return { largeur, hauteur };
  const ratio = max / plusGrand;
  return {
    largeur: Math.max(1, Math.round(largeur * ratio)),
    hauteur: Math.max(1, Math.round(hauteur * ratio)),
  };
}

/** Dimensions finales : la largeur tient dans `max`, sans jamais agrandir. */
export function dimensionsLargeur(largeur: number, hauteur: number, max: number) {
  if (largeur <= max) return { largeur, hauteur };
  return { largeur: max, hauteur: Math.max(1, Math.round((hauteur * max) / largeur)) };
}

export function risqueFloue(largeur: number): boolean {
  return largeur < LARGEUR_MIN_NETTE;
}

/** Nom aléatoire, jamais réutilisé : 32 caractères hexadécimaux. */
export function nomAleatoire(): string {
  const octets = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(octets, (o) => o.toString(16).padStart(2, "0")).join("");
}

export function nomFichier(chemin: string, taille: number): string {
  const extension = chemin.endsWith("j") ? "jpg" : chemin.endsWith("p") ? "png" : "webp";
  return `${chemin}_${taille}.${extension}`;
}

/** Tous les fichiers publics d'une photo. */
export function nomsFichiers(chemin: string): string[] {
  return largeursPhoto(chemin).map((taille) => nomFichier(chemin, taille));
}

/**
 * Adresse publique d'une photo, toujours sur le domaine du site.
 * Le préfixe /images/p/ est réservé à l'espace photos ; les images fixes du site vont
 * directement dans /images/, sans jamais utiliser le dossier « p ».
 * Pour une photo nette, la copie la plus proche au-dessus est servie (960 pour 600, 1600 pour 1400).
 */
export function adressePhoto(chemin: string, taille: TaillePhoto): string {
  const reelle = estNette(chemin) ? (taille === 600 ? 960 : 1600) : taille;
  return `/images/p/${nomFichier(chemin, reelle)}`;
}

/**
 * Attributs d'une image de produit : le navigateur choisit la copie selon la place à l'écran.
 * `sizes` dit la largeur affichée, par exemple « 50vw » ou « 72px ».
 */
export function sourcesPhoto(chemin: string, sizes: string) {
  return {
    sizes,
    srcSet: largeursPhoto(chemin)
      .map((largeur) => `/images/p/${nomFichier(chemin, largeur)} ${largeur}w`)
      .join(", "),
    src: adressePhoto(chemin, 600),
  };
}
