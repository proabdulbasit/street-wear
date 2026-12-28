// Ce que le panier affiche selon son état. Rien ici ne calcule un prix, un stock ou une remise.
import type { EtapeCommande } from "@/lib/panier";

export type LogoBulle = "sac" | "fleche";

/** Texte de la bulle du bas du panier : sa clé dans la table `textes` et son logo. */
export function etatBulle(etat: {
  etape: EtapeCommande | null;
  /** Envoi de la commande en cours. */
  occupe: boolean;
  /** Vrai après le premier toucher : la bulle nomme ce qui manque. */
  guide: boolean;
}): { cle: string; logo: LogoBulle } {
  if (etat.etape === "remplacer") return { cle: "bulle.remplacer", logo: "fleche" };
  if (etat.occupe) return { cle: "bulle.verification", logo: "fleche" };
  if (etat.etape === null) return { cle: "bulle.envoyer", logo: "fleche" };
  if (etat.guide) return { cle: `bulle.${etat.etape}`, logo: "fleche" };
  return { cle: "bulle.commander", logo: "sac" };
}

/** « Commander | 3 pièces » → gauche « Commander », droite « 3 pièces ». Sans signe |, tout va à gauche. */
export function couperBulle(texte: string): { gauche: string; droite: string } {
  const coupe = texte.indexOf("|");
  if (coupe < 0) return { gauche: texte.trim(), droite: "" };
  return { gauche: texte.slice(0, coupe).trim(), droite: texte.slice(coupe + 1).trim() };
}

/** Pièces qui manquent pour une livraison : on compte les pièces, pas les lignes. */
export function piecesManquantes(pieces: number, minimum: number): number {
  return Math.max(0, minimum - pieces);
}
