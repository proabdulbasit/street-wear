// Règles de la commande, sans accès au backend : numéro WhatsApp, message et lien. Testées.
import { z } from "zod";
import type { Langue } from "@/lib/catalogue";
import { centimesVersTexte } from "@/lib/produits";
import { NOM_PRODUIT_MAX } from "@/lib/nom-produit";

export const codePostalBelge = z.string().regex(/^[1-9][0-9]{3}$/);
export const MAX_PRENOM = 30;
export const MAX_PRECISION = 140;

/**
 * Numéro WhatsApp au format international, chiffres seulement : « 0470 00 00 00 » → « 32470000000 ».
 * Accepte les espaces, le +, le 00 et un numéro belge commençant par 0. Vide → vide ; invalide → null.
 */
export function normaliserNumeroWhatsapp(saisie: string): string | null {
  const brut = saisie.trim().replace("(0)", "");
  if (brut === "") return "";
  if (!/^\+?[\d\s().\-/]+$/.test(brut)) return null;
  let chiffres = brut.replace(/\D/g, "");
  if (!brut.startsWith("+")) {
    if (chiffres.startsWith("00")) chiffres = chiffres.slice(2);
    else if (chiffres.startsWith("0")) chiffres = `32${chiffres.slice(1)}`;
  }
  if (!/^[1-9]\d{7,14}$/.test(chiffres)) return null;
  // Belgique : 32 puis 9 chiffres pour un mobile (4…), 8 chiffres pour un fixe.
  if (chiffres.startsWith("32") && !/^32(4\d{8}|[1-35-9]\d{7})$/.test(chiffres)) return null;
  return chiffres;
}

/** Texte écrit par le client : sans gras, italique ni barré WhatsApp, sur une seule ligne. */
export function nettoyerTexteClient(texte: string, longueur: number): string {
  return texte
    .replace(/[*_~`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, longueur)
    .trim();
}

/** Prix dans le message : « 50 € », « € 50 », « €50 ». */
export function prixDuMessage(centimes: number, langue: Langue): string {
  const texte = centimesVersTexte(centimes);
  if (langue === "nl") return `€ ${texte}`;
  if (langue === "en") return `€${texte.replace(",", ".")}`;
  return `${texte} €`;
}

const MOTS: Record<
  Langue,
  {
    commande: string;
    retrait: string;
    livraison: string;
    total: string;
    aConvenir: string;
    precision: string;
    codePostal: string;
    deux: string;
  }
> = {
  fr: {
    commande: "COMMANDE",
    retrait: "Retrait",
    livraison: "Livraison",
    total: "TOTAL",
    aConvenir: "+ livraison à convenir",
    precision: "Précision",
    codePostal: "Code postal",
    deux: " : ",
  },
  nl: {
    commande: "BESTELLING",
    retrait: "Afhalen",
    livraison: "Levering",
    total: "TOTAAL",
    aConvenir: "+ levering af te spreken",
    precision: "Opmerking",
    codePostal: "Postcode",
    deux: ": ",
  },
  en: {
    commande: "ORDER",
    retrait: "Pickup",
    livraison: "Delivery",
    total: "TOTAL",
    aConvenir: "+ delivery to be arranged",
    precision: "Note",
    codePostal: "Postal code",
    deux: ": ",
  },
};

export type DonneesMessage = {
  langue: Langue;
  /** Numéro de commande, ou le repère que la base remplace par le numéro. */
  numero: string;
  prenom: string;
  mode: "retrait" | "livraison";
  /** Nom de la ville dans la langue du message ; null pour une livraison. */
  ville: string | null;
  codePostal?: string | null;
  /** `taille` null : article sans taille. `prixCentimes` : prix de la ligne entière. */
  lignes: {
    quantite: number;
    nom: string;
    taille: string | null;
    prixCentimes: number;
    reference: string;
  }[];
  packs: { nom: string; fois: number; remiseCentimes: number }[];
  code: { code: string; remiseCentimes: number } | null;
  totalCentimes: number;
  precision: string;
  debut?:string;
  /** Phrase de fin choisie dans le panel, jamais traduite. */
  fin: string;
};

/** Le message WhatsApp de la commande : même structure, même ordre et même gras dans les trois langues. */
export function messageCommande(d: DonneesMessage): string {
  const m = MOTS[d.langue];
  const prix = (centimes: number) => prixDuMessage(centimes, d.langue);
  const lieu = d.mode === "livraison" ? m.livraison : `${m.retrait} ${d.ville ?? ""}`.trim();
  const lignes = [
    ...(d.debut?.trim()?[d.debut.trim(),""]:[]),
    `*${m.commande} #${d.numero}*`,
    `${nettoyerTexteClient(d.prenom, MAX_PRENOM)} · *${lieu}*`,
  ];
  if (d.mode === "livraison" && d.codePostal) lignes.push(`${m.codePostal}${m.deux}${d.codePostal}`);
  lignes.push("");
  for (const l of d.lignes) {
    const taille = l.taille ? ` · *${l.taille}*` : "";
    lignes.push(
      `*${l.quantite}x* ${nettoyerTexteClient(l.nom, NOM_PRODUIT_MAX)}${taille} · ${prix(l.prixCentimes)}`,
    );
    lignes.push(`     ${l.reference}`);
  }
  lignes.push("");
  for (const pack of d.packs) {
    if (pack.remiseCentimes <= 0) continue;
    const fois = pack.fois > 1 ? ` × ${pack.fois}` : "";
    lignes.push(
      `${nettoyerTexteClient(pack.nom, 160)}${fois}${m.deux}-${prix(pack.remiseCentimes)}`,
    );
  }
  if (d.code && d.code.remiseCentimes > 0)
    lignes.push(`Code ${d.code.code}${m.deux}-${prix(d.code.remiseCentimes)}`);
  lignes.push(`*${m.total}${m.deux}${prix(d.totalCentimes)} cash*`);
  if (d.mode === "livraison") lignes.push(m.aConvenir);
  const precision = nettoyerTexteClient(d.precision, MAX_PRECISION);
  if (precision) lignes.push("", `${m.precision}${m.deux}${precision}`);
  const fin = d.fin.trim();
  if (fin) lignes.push("", fin);
  return lignes.join("\n");
}

/** Lien qui ouvre WhatsApp sur le numéro du propriétaire, avec le message déjà écrit. */
export function lienWhatsapp(numero: string, message: string): string {
  return `https://wa.me/${numero}?text=${encodeURIComponent(message)}`;
}

/** Ce que la page de confirmation affiche, dans la langue de la commande. */
export type RecapCommande = {
  numero: number;
  langue: Langue;
  mode: "retrait" | "livraison";
  ville: string | null;
  codePostal?: string | null;
  lignes: {
    nom: string;
    reference: string;
    /** null : article sans taille. */
    taille: string | null;
    genre: "pointures" | "tailles" | "unique";
    quantite: number;
    prixCentimes: number;
    photo: string | null;
  }[];
  packs: { nom: string; fois: number; remiseCentimes: number }[];
  code: { code: string; remiseCentimes: number } | null;
  totalCentimes: number;
};

export function langueValide(valeur: string): Langue {
  return valeur === "nl" || valeur === "en" ? valeur : "fr";
}
