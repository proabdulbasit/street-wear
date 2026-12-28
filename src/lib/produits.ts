// Règles simples des produits, sans accès au backend : utilisables partout et testées.

/** « 59,90 », « 59.9 » ou « 59 » → 5990, 5990, 5900. Renvoie null si le texte n'est pas un prix. */
export function eurosVersCentimes(texte: string): number | null {
  const propre = texte.trim().replace(/\s/g, "").replace("€", "").replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(propre)) return null;
  const [euros = "0", decimales = ""] = propre.split(".");
  return Number(euros) * 100 + Number(decimales.padEnd(2, "0"));
}

/** 5990 → « 59,90 » (pour un champ de saisie). */
export function centimesVersTexte(centimes: number): string {
  const euros = Math.floor(centimes / 100);
  const reste = centimes % 100;
  return reste === 0 ? String(euros) : `${euros},${String(reste).padStart(2, "0")}`;
}

/** 5990 → « 59,90 € », 12000 → « 120 € ». */
export function formaterPrix(centimes: number): string {
  return `${centimesVersTexte(centimes)} €`;
}

/** Stock par taille en petit : « 40·2  41·1  42·0 », dans l'ordre des tailles de la catégorie. */
export function resumeStock(tailles: readonly string[], stocks: Record<string, number>): string {
  if (tailles.length === 1 && tailles[0] === "UNIQUE") return `Stock·${stocks["UNIQUE"] ?? 0}`;
  return tailles
    .filter((taille) => taille in stocks)
    .map((taille) => `${taille}·${stocks[taille] ?? 0}`)
    .join("  ");
}

/** Quantité saisie à la main : entier entre 0 et 999. */
export function quantiteValide(texte: string): number {
  const nombre = Math.floor(Number(texte.replace(/[^\d]/g, "")));
  if (!Number.isFinite(nombre) || nombre < 0) return 0;
  return Math.min(nombre, 999);
}

/** Attente imposée après des essais de connexion ratés : rien avant 5, puis 30 s, 60 s, 120 s… (10 min max). */
export function attenteApresEchecs(echecs: number): number {
  if (echecs < 5) return 0;
  return Math.min(30 * 2 ** (echecs - 5), 600);
}

/** Ce qui manque pour afficher un produit sur le site. */
export type Manque = "photo" | "titre" | "prix";

export function manquePublication(produit: {
  nom: string;
  prixCentimes: number | null;
  nombrePhotos: number;
}): Manque[] {
  const manque: Manque[] = [];
  if (produit.nombrePhotos <= 0) manque.push("photo");
  if (produit.nom.trim().length === 0) manque.push("titre");
  if (produit.prixCentimes === null || produit.prixCentimes <= 0) manque.push("prix");
  return manque;
}

const NOMS_MANQUE: Record<Manque, string> = {
  photo: "une photo",
  titre: "un titre",
  prix: "un prix",
};

/** « une photo et un prix », « une photo, un titre et un prix ». */
export function phraseManque(manque: readonly Manque[]): string {
  const noms = manque.map((m) => NOMS_MANQUE[m]);
  if (noms.length <= 1) return noms[0] ?? "";
  return `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1] ?? ""}`;
}

/** État d'une taille : épuisée à 0, basse de 1 jusqu'au seuil réglé dans la base. */
export type EtatStock = "epuise" | "bas" | "ok";

export function etatStock(quantite: number, seuil: number): EtatStock {
  if (quantite <= 0) return "epuise";
  return quantite <= seuil ? "bas" : "ok";
}

/** Produit épuisé : plus aucune pièce. Bientôt épuisé : au moins une taille au seuil ou en dessous. */
export function etatProduit(
  tailles: readonly string[],
  stocks: Record<string, number>,
  seuil: number,
): EtatStock {
  const quantites = tailles.map((taille) => stocks[taille] ?? 0);
  if (quantites.every((q) => q <= 0)) return "epuise";
  return quantites.some((q) => etatStock(q, seuil) === "bas") ? "bas" : "ok";
}

/** Une taille à enregistrer : la valeur lue au départ et la valeur voulue. */
export type LigneStock = { taille: string; attendu: number; nouveau: number };

/** Seules les tailles que j'ai changées partent au serveur : les autres ne sont jamais réécrites. */
export function changementsStock(
  tailles: readonly string[],
  lus: Record<string, number>,
  saisis: Record<string, number>,
): LigneStock[] {
  return tailles
    .map((taille) => ({
      taille,
      attendu: lus[taille] ?? 0,
      nouveau: saisis[taille] ?? lus[taille] ?? 0,
    }))
    .filter((ligne) => ligne.attendu !== ligne.nouveau);
}

/** Une taille changée par quelqu'un d'autre pendant ma modification. */
export type ConflitStock = { taille: string; attendu: number; actuel: number; voulu: number };

export function lireConflits(valeur: unknown): ConflitStock[] {
  if (!Array.isArray(valeur)) return [];
  return valeur.flatMap((v: unknown) => {
    if (!v || typeof v !== "object") return [];
    const o = v as Record<string, unknown>;
    const taille = o["taille"];
    const attendu = o["attendu"];
    const actuel = o["actuel"];
    const voulu = o["voulu"];
    return typeof taille === "string" &&
      typeof attendu === "number" &&
      typeof actuel === "number" &&
      typeof voulu === "number"
      ? [{ taille, attendu, actuel, voulu }]
      : [];
  });
}

/** Après un conflit : la valeur lue devient celle de la base ; « garder » abandonne aussi la mienne. */
export function resoudreConflits(
  lus: Record<string, number>,
  saisis: Record<string, number>,
  conflits: readonly ConflitStock[],
  choix: "garder" | "mettre",
): { lus: Record<string, number>; saisis: Record<string, number> } {
  const nouveauxLus = { ...lus };
  const nouveauxSaisis = { ...saisis };
  for (const conflit of conflits) {
    nouveauxLus[conflit.taille] = conflit.actuel;
    if (choix === "garder") nouveauxSaisis[conflit.taille] = conflit.actuel;
  }
  return { lus: nouveauxLus, saisis: nouveauxSaisis };
}

/** Tailles qui ont du stock et que la nouvelle catégorie ne propose pas. */
export function stockPerdu(
  stocks: Record<string, number>,
  nouvellesTailles: readonly string[],
): { taille: string; quantite: number }[] {
  return Object.entries(stocks)
    .filter(([taille, quantite]) => quantite > 0 && !nouvellesTailles.includes(taille))
    .map(([taille, quantite]) => ({ taille, quantite }));
}

/** Changement de prix sur plusieurs produits : même prix pour tous, ou un montant en moins ou en plus. */
export type ModePrix = "fixe" | "baisse" | "hausse";

/** Nouveau prix d'un produit ; null s'il tombe à zéro ou en dessous. */
export function prixDuLot(ancien: number, mode: ModePrix, montant: number): number | null {
  const nouveau =
    mode === "fixe" ? montant : mode === "baisse" ? ancien - montant : ancien + montant;
  return Number.isInteger(nouveau) && nouveau > 0 && nouveau <= 99_999_999 ? nouveau : null;
}

/** Obligatoires pour publier un produit : une photo, un titre, un prix. */
export function peutPublier(produit: {
  nom: string;
  prixCentimes: number | null;
  nombrePhotos: number;
}): boolean {
  return manquePublication(produit).length === 0;
}
