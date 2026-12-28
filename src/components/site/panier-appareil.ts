// Panier enregistré sur l'appareil : il reste là quand le client ferme le navigateur et revient.
import { useSyncExternalStore } from "react";

import type { RecapCommande } from "@/lib/commande";
import {
  CLE_PANIER,
  ecrirePanier,
  lirePanier,
  type LignePanier,
} from "@/lib/panier-format";
import type { CodePromo } from "@/lib/panier";

const VIDE: LignePanier[] = [];
const ecouteurs = new Set<() => void>();
let texteLu: string | null | undefined;
let lignesLues: LignePanier[] = VIDE;
// Si l'appareil refuse l'enregistrement (navigation privée stricte), le panier vit le temps de la visite.
let enMemoire: string | null = null;

function lire(): LignePanier[] {
  let texte: string | null;
  try {
    texte = window.localStorage.getItem(CLE_PANIER) ?? enMemoire;
  } catch {
    texte = enMemoire;
  }
  if (texte !== texteLu) {
    texteLu = texte;
    lignesLues = texte ? lirePanier(texte) : VIDE;
  }
  return lignesLues;
}

function abonner(prevenir: () => void): () => void {
  const autreOnglet = (evenement: StorageEvent) => {
    if (evenement.key === null || evenement.key === CLE_PANIER) prevenir();
  };
  ecouteurs.add(prevenir);
  window.addEventListener("storage", autreOnglet);
  return () => {
    ecouteurs.delete(prevenir);
    window.removeEventListener("storage", autreOnglet);
  };
}

/** Le panier de l'appareil. Vide pendant le rendu du serveur, puis lu sur l'appareil. */
export function usePanier(): LignePanier[] {
  return useSyncExternalStore(abonner, lire, () => VIDE);
}

/** Panier du moment, à lire dans un gestionnaire d'événement (jamais pendant le rendu). */
export function panierActuel(): LignePanier[] {
  return lire();
}

export function enregistrerPanier(lignes: LignePanier[]): void {
  const texte = ecrirePanier(lignes);
  enMemoire = texte;
  try {
    window.localStorage.setItem(CLE_PANIER, texte);
  } catch {
    // Enregistrement refusé : le panier reste en mémoire.
  }
  for (const prevenir of ecouteurs) prevenir();
}

/** Ce que le client a déjà choisi ou écrit dans la page du panier. */
export type Brouillon = {
  mode: "retrait" | "livraison" | null;
  ville: string | null;
  codePostal:string;
  prenom: string;
  precision: string;
  precisionOuverte: boolean;
  code: CodePromo | null;
  /** Vrai après le premier toucher : le bouton du bas nomme ce qui manque. */
  guide: boolean;
};

// Gardé en mémoire seulement, le temps de la visite : rien de la commande n'est enregistré sur l'appareil.
// Écrit uniquement depuis le navigateur (jamais pendant le rendu du serveur).
let brouillon: Brouillon = {
  mode: null,
  ville: null,
  codePostal:"",
  prenom: "",
  precision: "",
  precisionOuverte: false,
  code: null,
  guide: false,
};

export function brouillonActuel(): Brouillon {
  return brouillon;
}

export function garderBrouillon(nouveau: Brouillon): void {
  brouillon = nouveau;
}

const BROUILLON_VIDE: Brouillon = { ...brouillon };

/** Après l'envoi de la commande : plus rien de ce que le client a écrit n'est gardé. */
export function oublierBrouillon(): void {
  brouillon = BROUILLON_VIDE;
}

function identifiant(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const o = crypto.getRandomValues(new Uint8Array(16));
  o[6] = ((o[6] ?? 0) & 0x0f) | 0x40;
  o[8] = ((o[8] ?? 0) & 0x3f) | 0x80;
  const h = Array.from(o, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// Le temps de la visite seulement : effacé à la fermeture de l'onglet, jamais gardé sur l'appareil.
function lireVisite<T>(nom: string): T | null {
  try {
    const texte = window.sessionStorage.getItem(nom);
    return texte ? (JSON.parse(texte) as T) : null;
  } catch {
    return null;
  }
}

function ecrireVisite(nom: string, valeur: unknown): void {
  try {
    if (valeur === null) window.sessionStorage.removeItem(nom);
    else window.sessionStorage.setItem(nom, JSON.stringify(valeur));
  } catch {
    // Refusé par l'appareil : la valeur reste en mémoire.
  }
}

let cleEnCours: { cle: string; contenu: string } | null = null;

/**
 * La clé unique de la commande en cours d'envoi. Tant que le contenu ne change pas, elle reste la même :
 * plusieurs touchers ou une connexion coupée donnent une seule commande.
 */
export function cleDeCommande(contenu: string): string {
  const gardee = cleEnCours ?? lireVisite<{ cle: string; contenu: string }>("envoi");
  if (gardee && gardee.contenu === contenu && typeof gardee.cle === "string") {
    cleEnCours = gardee;
    return gardee.cle;
  }
  cleEnCours = { cle: identifiant(), contenu };
  ecrireVisite("envoi", cleEnCours);
  return cleEnCours.cle;
}

/** La commande que le client vient d'envoyer, pour la page de confirmation. */
export type Confirmation = { cle: string; recap: RecapCommande };

let confirmation: Confirmation | null = null;

export function garderConfirmation(nouvelle: Confirmation): void {
  confirmation = nouvelle;
  cleEnCours = null;
  ecrireVisite("envoi", null);
  ecrireVisite("commande", nouvelle);
}

export function confirmationActuelle(): Confirmation | null {
  if (confirmation) return confirmation;
  const lue = lireVisite<Confirmation>("commande");
  const recap = lue?.recap;
  if (
    !lue ||
    typeof lue.cle !== "string" ||
    !recap ||
    typeof recap.numero !== "number" ||
    !Array.isArray(recap.lignes)
  ) {
    return null;
  }
  confirmation = lue;
  return lue;
}
