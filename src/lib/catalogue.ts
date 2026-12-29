// Règles du catalogue client, sans accès au backend : utilisables partout et testées.
import { ordonnerTailles } from "@/lib/tailles";

export const PAR_PAGE = 12;
export const MAX_RESULTATS_RECHERCHE = 24;
export const LANGUES = ["fr", "nl", "en"] as const;
export type Langue = (typeof LANGUES)[number];

/** Langue montrée à un visiteur qui n'a encore rien choisi et que la base ne règle pas. */
export const LANGUE_DEPART: Langue = "nl";

/** Une valeur parmi les trois langues du site, sinon rien. */
export function langueValide(v: unknown): Langue | null {
  return v === "fr" || v === "nl" || v === "en" ? v : null;
}

/** Catégorie telle que le site client la reçoit. `code` sert dans l'adresse de la page. */
export type CategoriePublique = {
  id: string;
  code: string;
  nomFr: string;
  nomNl: string;
  nomEn: string;
  motFr: string;
  motNl: string;
  motEn: string;
  plurielFr: string;
  plurielNl: string;
  plurielEn: string;
  typeTaille: "pointures" | "tailles" | "unique";
  tailles: string[];
  filtreModele: boolean;
};

/** Produit du catalogue public, tel que le serveur le lit : visible et en stock. */
export type LigneCatalogue = {
  id: string;
  reference: string;
  nom: string;
  categorieId: string;
  modele: string | null;
  marqueId?: string | null;
  marqueNom?: string | null;
  prixCentimes: number;
  photo: string | null;
  /** Photo principale à montrer en entier (article sans fond) ; sinon elle remplit le cadre. */
  photoEntiere: boolean;
  tailles: string[];
  /** Toutes les tailles proposées, en stock ou non ; jamais de quantité. */
  toutesTailles?: string[];
  derniere: boolean;
};

/** Ce qu'une carte du catalogue affiche, et rien d'autre. */
export type CarteCatalogue = {
  id: string;
  reference: string;
  nom: string;
  prixCentimes: number;
  photo: string | null;
  entiere: boolean;
  tailles: string[];
  derniere: boolean;
  unique: boolean;
};

/** Fiche d'un produit : ses photos et, pour chaque taille, le stock disponible plafonné par le serveur. */
export type FichePublique = {
  id: string;
  reference: string;
  nom: string;
  categorieId: string;
  prixCentimes: number;
  conseil: string | null;
  photos: string[];
  /** Photos à montrer en entier (article sans fond) ; les autres remplissent la zone. */
  photosEntieres: string[];
  tailles: { taille: string; disponible: number }[];
};

export type Filtres = { cat: string; t: string[]; m: string[] };

/** Tailles et modèles en stock dans une catégorie ; `lignes` sert à compter sans rappeler le serveur. */
export type Facettes = {
  tailles: string[];
  modeles: string[];
  marques?: {id:string;nom:string;nombre?:number}[];
  lignes: [tailles: string[], modele: string | null][];
};

export type PageCatalogue = { produits: CarteCatalogue[]; total: number; suivante: number | null };

export function categorieParCode(
  categories: readonly CategoriePublique[],
  code: string,
): CategoriePublique | undefined {
  if (code === "") return undefined;
  return categories.find((c) => c.code === code);
}

/** Une catégorie a des filtres si ses tailles se choisissent ou si elle filtre par modèle. */
export function aDesFiltres(categorie: CategoriePublique | undefined): boolean {
  return categorie !== undefined;
}

/** Garde seulement les filtres que la catégorie accepte ; « Tout » n'en a aucun. */
export function filtresApplicables(
  categorie: CategoriePublique | undefined,
  tailles: readonly string[],
  modeles: readonly string[],
): { t: string[]; m: string[] } {
  if (!categorie) return { t: [], m: [] };
  const t =
    categorie.typeTaille === "unique"
      ? []
      : [...new Set(tailles)];
  const m = [...new Set(modeles)].sort((a, b) => a.localeCompare(b));
  return { t, m };
}

function correspond(
  taillesProduit: readonly string[],
  modeleProduit: string | null,
  tailles: readonly string[],
  modeles: readonly string[],
): boolean {
  if (tailles.length > 0 && !tailles.some((taille) => taillesProduit.includes(taille)))
    return false;
  if (modeles.length > 0 && (modeleProduit === null || !modeles.includes(modeleProduit)))
    return false;
  return true;
}

/** Produits d'une catégorie (ou tous), avec au moins une des tailles et un des modèles choisis. */
export function filtrerCatalogue(
  lignes: readonly LigneCatalogue[],
  categories: readonly CategoriePublique[],
  filtres: Filtres,
): LigneCatalogue[] {
  const categorie = categorieParCode(categories, filtres.cat);
  if (filtres.cat !== "" && !categorie) return [];
  const { t, m } = filtresApplicables(categorie, filtres.t, filtres.m);
  return lignes.filter(
    (ligne) =>
      (!categorie || ligne.categorieId === categorie.id) &&
      correspond(ligne.tailles, ligne.marqueId ?? null, t, m),
  );
}

export function facettesDe(
  lignes: readonly LigneCatalogue[],
  categorie: CategoriePublique | undefined,
): Facettes {
  if (!categorie || !aDesFiltres(categorie)) return { tailles: [], modeles: [], lignes: [] };
  const produits = lignes.filter((ligne) => ligne.categorieId === categorie.id);
  const enStock = new Set(produits.flatMap((ligne) => ligne.tailles));
  const modeles = new Set<string>();
  for (const ligne of produits) if (ligne.marqueId) modeles.add(ligne.marqueId);
  const nombres = new Map<string, number>();
  for (const ligne of produits) if (ligne.marqueId) nombres.set(ligne.marqueId, (nombres.get(ligne.marqueId) ?? 0) + 1);
  return {
    tailles:
      categorie.typeTaille === "unique" ? [] : ordonnerTailles([...enStock]),
    modeles: [...modeles].sort((a, b) => a.localeCompare(b)),
    marques: [...new Map(produits.filter(p=>p.marqueId&&p.marqueNom).map(p=>[p.marqueId!,{id:p.marqueId!,nom:p.marqueNom!,nombre:nombres.get(p.marqueId!)??0}])).values()].sort((a,b)=>a.nom.localeCompare(b.nom)),
    lignes: produits.map((ligne) => [ligne.tailles, ligne.marqueId ?? null]),
  };
}

/** Nombre exact de produits pour un choix de filtres, calculé comme le serveur. */
export function compterAvecFacettes(
  facettes: Facettes,
  tailles: readonly string[],
  modeles: readonly string[],
): number {
  return facettes.lignes.filter(([t, m]) => correspond(t, m, tailles, modeles)).length;
}

/** Minuscules, sans accents ni espaces en trop : « Montánte » → « montante ». */
export function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Recherche par nom, modèle ou référence : chaque mot tapé doit se trouver dans l'un des trois. */
export function chercherCatalogue(
  lignes: readonly LigneCatalogue[],
  recherche: string,
): LigneCatalogue[] {
  const mots = normaliser(recherche).split(" ").filter(Boolean);
  if (mots.length === 0) return [];
  return lignes.filter((ligne) => {
    const texte = normaliser(`${ligne.nom} ${ligne.marqueNom ?? ""} ${ligne.modele ?? ""} ${ligne.reference}`);
    return mots.every((mot) => texte.includes(mot));
  });
}

export function versCarte(
  ligne: LigneCatalogue,
  categories: readonly CategoriePublique[],
): CarteCatalogue {
  const categorie = categories.find((c) => c.id === ligne.categorieId);
  return {
    id: ligne.id,
    reference: ligne.reference,
    nom: ligne.nom,
    prixCentimes: ligne.prixCentimes,
    photo: ligne.photo,
    entiere: ligne.photoEntiere,
    tailles: ligne.tailles,
    derniere: ligne.derniere,
    unique: categorie?.typeTaille === "unique",
  };
}

/** Page `numero` (à partir de 0) d'une liste, par 12. */
export function pageDe(
  lignes: readonly LigneCatalogue[],
  categories: readonly CategoriePublique[],
  numero: number,
): PageCatalogue {
  const debut = Math.max(0, numero) * PAR_PAGE;
  const produits = lignes.slice(debut, debut + PAR_PAGE).map((l) => versCarte(l, categories));
  return {
    produits,
    total: lignes.length,
    suivante: debut + PAR_PAGE < lignes.length ? numero + 1 : null,
  };
}

/** Une valeur parmi trois langues : celle de la langue demandée, sinon le français. */
export function selonLangue(langue: Langue, fr: string, nl: string, en: string): string {
  return (langue === "nl" ? nl : langue === "en" ? en : "").trim() || fr.trim();
}

export function nomDe(c: CategoriePublique, langue: Langue): string {
  return selonLangue(langue, c.nomFr, c.nomNl, c.nomEn);
}

/** Le mot au singulier, avec son article : « une paire », « een paar », « a pair ». */
export function motDe(c: CategoriePublique, langue: Langue): string {
  return selonLangue(langue, c.motFr, c.motNl, c.motEn);
}

export function plurielDe(c: CategoriePublique, langue: Langue): string {
  return selonLangue(langue, c.plurielFr, c.plurielNl, c.plurielEn);
}

/** « une paire » → « paire », « een paar » → « paar ». */
export function sansArticle(mot: string): string {
  return mot
    .trim()
    .replace(/^(une|un|des|les|la|le|l'|een|de|het|an|a|the)\s+|^l'/i, "")
    .trim();
}

/** Plus de 5 tailles en stock : la carte affiche « 36 à 45 ». Sinon null, et elles s'affichent une par une. */
export function plageDeTailles(tailles: readonly string[]): { de: string; a: string } | null {
  const de = tailles[0];
  const a = tailles[tailles.length - 1];
  return tailles.length > 5 && de !== undefined && a !== undefined ? { de, a } : null;
}

/** « une paire » → « ta paire », « un sac » → « ton sac », « een paar » → « je paar ». */
export function possessif(mot: string, langue: Langue): string {
  const nom = sansArticle(mot);
  if (nom === "") return "";
  if (langue === "nl") return `je ${nom}`;
  if (langue === "en") return `your ${nom}`;
  const feminin = /^une\s/i.test(mot.trim()) && !/^[aeiouyhàâéèêëîïôöûü]/i.test(nom);
  return `${feminin ? "ta" : "ton"} ${nom}`;
}

/** Le mot qui suit un nombre : « paire » pour 1, « paires » au-delà, sinon le mot général. */
export function motPourNombre(
  nombre: number,
  categorie: CategoriePublique | undefined,
  langue: Langue,
  general: { un: string; plusieurs: string },
): string {
  const un = sansArticle(categorie ? motDe(categorie, langue) : "");
  const plusieurs = categorie ? plurielDe(categorie, langue) : "";
  if (nombre === 1) return un || general.un;
  return plusieurs || general.plusieurs;
}

/** Remplace {n}, {mot}… dans un texte. Une valeur absente laisse la place vide. */
export function interpoler(texte: string, valeurs: Record<string, string | number> = {}): string {
  return texte.replace(/\{(\w+)\}/g, (_, cle: string) => String(valeurs[cle] ?? "")).trim();
}

/** Lit la langue retenue sur l'appareil dans l'en-tête des cookies. */
export function langueDuCookie(cookies: string): Langue | null {
  const trouve = /(?:^|;\s*)langue=(fr|nl|en)(?:;|$)/.exec(cookies);
  return langueValide(trouve?.[1]);
}
