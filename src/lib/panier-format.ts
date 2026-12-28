// Lecture et compteur du panier, sans calcul de prix ni de promo.
import { CHEMIN_PHOTO_VALIDE } from "./photos";
import { NOM_PRODUIT_MAX } from "./nom-produit";
export const CLE_PANIER = "panier";
export const MAX_LIGNES_PANIER = 60;
export const MAX_PAR_LIGNE = 99;

/** Un article du panier : le produit, la taille et la quantité, avec ce qu'il faut pour l'afficher. */
export type LignePanier = {
  id: string;
  reference: string;
  taille: string;
  quantite: number;
  nom: string;
  prixCentimes: number;
  photo: string | null;
};

const IDENTIFIANT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function entier(valeur: unknown, mini: number, maxi: number): number | null {
  return typeof valeur === "number" && Number.isInteger(valeur) && valeur >= mini && valeur <= maxi
    ? valeur
    : null;
}

function texte(valeur: unknown, longueur: number): string | null {
  return typeof valeur === "string" && valeur !== "" && valeur.length <= longueur ? valeur : null;
}

/** Relit le panier enregistré. Tout ce qui est abîmé ou inattendu est ignoré, sans erreur. */
export function lirePanier(enregistre: string | null): LignePanier[] {
  if (!enregistre) return [];
  let brut: unknown;
  try {
    brut = JSON.parse(enregistre);
  } catch {
    return [];
  }
  const liste =
    typeof brut === "object" && brut !== null && Array.isArray((brut as { lignes?: unknown }).lignes)
      ? ((brut as { lignes: unknown[] }).lignes)
      : [];
  const lignes: LignePanier[] = [];
  for (const element of liste) {
    if (typeof element !== "object" || element === null) continue;
    const e = element as Record<string, unknown>;
    const id = texte(e["id"], 36);
    const reference = texte(e["reference"], 12);
    const taille = texte(e["taille"], 12);
    const nom = texte(e["nom"], NOM_PRODUIT_MAX);
    const quantite = entier(e["quantite"], 1, MAX_PAR_LIGNE);
    const prixCentimes = entier(e["prixCentimes"], 0, 100_000_000);
    if (!id || !IDENTIFIANT.test(id) || !reference || !taille || !nom || quantite === null || prixCentimes === null) {
      continue;
    }
    if (lignes.some((l) => l.id === id && l.taille === taille)) continue;
    const photo = texte(e["photo"], 64);
    lignes.push({ id, reference, taille, quantite, nom, prixCentimes, photo: photo && CHEMIN_PHOTO_VALIDE.test(photo) ? photo : null });
    if (lignes.length >= MAX_LIGNES_PANIER) break;
  }
  return lignes;
}

export function ecrirePanier(lignes: readonly LignePanier[]): string {
  return JSON.stringify({ v: 1, lignes });
}

export function nombreDePieces(lignes: readonly { quantite: number }[]): number {
  return lignes.reduce((somme, ligne) => somme + ligne.quantite, 0);
}

