// Règles des commandes dans le panel, sans accès au backend : statuts, recherche, ancienneté
// et recalcul d'une commande modifiée. Utilisées par le serveur et par le panel, et testées.
import {
  calculerPacks,
  remiseDuCode,
  type CodePromo,
  type PackActif,
  type Piece,
} from "@/lib/panier";

export const STATUTS = ["a_valider", "validee", "livree", "refusee", "annulee"] as const;
export type Statut = (typeof STATUTS)[number];

export const NOM_STATUT: Record<Statut, string> = {
  a_valider: "À valider",
  validee: "Validée",
  livree: "Livrée",
  refusee: "Refusée",
  annulee: "Annulée",
};

export function statutValide(valeur: string): Statut {
  return (STATUTS as readonly string[]).includes(valeur) ? (valeur as Statut) : "a_valider";
}

/**
 * Les seuls changements de statut permis, avec leur effet sur le stock et sur le code promo.
 * `devalider` est le bouton « Annuler » qui reste quelques secondes après « Valider ».
 * La base applique exactement ce tableau ; tout autre changement est refusé.
 */
export const ACTIONS = {
  valider: { de: "a_valider", vers: "validee", stock: "baisse", rendCode: false },
  refuser: { de: "a_valider", vers: "refusee", stock: "rien", rendCode: true },
  livrer: { de: "validee", vers: "livree", stock: "rien", rendCode: false },
  annuler: { de: "validee", vers: "annulee", stock: "revient", rendCode: true },
  devalider: { de: "validee", vers: "a_valider", stock: "revient", rendCode: false },
} as const satisfies Record<
  string,
  { de: Statut; vers: Statut; stock: "baisse" | "revient" | "rien"; rendCode: boolean }
>;
export type ActionCommande = keyof typeof ACTIONS;
export const NOMS_ACTIONS = Object.keys(ACTIONS) as [ActionCommande, ...ActionCommande[]];

export function actionPermise(statut: string, action: ActionCommande): boolean {
  return ACTIONS[action].de === statut;
}

/** Une commande se modifie tant qu'elle est à valider ou validée. */
export function modifiable(statut: string): boolean {
  return statut === "a_valider" || statut === "validee";
}

export const FILTRES = [
  { cle: "a_valider", nom: "À valider", statuts: ["a_valider"] },
  { cle: "validees", nom: "Validées", statuts: ["validee"] },
  { cle: "livrees", nom: "Livrées", statuts: ["livree"] },
  { cle: "annulees", nom: "Annulées", statuts: ["annulee", "refusee"] },
] as const satisfies readonly { cle: string; nom: string; statuts: readonly Statut[] }[];
export type FiltreCommandes = (typeof FILTRES)[number]["cle"];

export function filtreValide(valeur: unknown): FiltreCommandes {
  return FILTRES.find((f) => f.cle === valeur)?.cle ?? "a_valider";
}

const MOIS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

/** « à l'instant », « il y a 5 min », « il y a 3 h », « il y a 2 j », puis la date. */
export function anciennete(creeLe: string, maintenant: number): string {
  const date = new Date(creeLe);
  const secondes = Math.max(0, Math.floor((maintenant - date.getTime()) / 1000));
  if (Number.isNaN(secondes)) return "";
  if (secondes < 60) return "à l'instant";
  if (secondes < 3600) return `il y a ${Math.floor(secondes / 60)} min`;
  if (secondes < 86_400) return `il y a ${Math.floor(secondes / 3600)} h`;
  if (secondes < 7 * 86_400) return `il y a ${Math.floor(secondes / 86_400)} j`;
  return `le ${date.getDate()} ${MOIS[date.getMonth()] ?? ""}`;
}

/** Recherche du panel : sans les caractères qui ont un sens dans une requête ; « #1042 » cherche le numéro 1042. */
export function motsDeRecherche(saisie: string): { mots: string; numero: number | null } {
  const mots = saisie
    .replace(/[%,()*\\"#_:.]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return { mots, numero: /^\d{1,9}$/.test(mots) ? Number(mots) : null };
}

/** Règle d'un pack, telle que la commande l'a copiée le jour où elle a été passée. */
export type ReglePack = {
  id: string;
  nom: string;
  prixCentimes: number;
  lignes: { categorieId: string; quantite: number; produits: string[] }[];
};

function objet(valeur: unknown): Record<string, unknown> | null {
  return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur)
    ? (valeur as Record<string, unknown>)
    : null;
}

function lireUneRegle(valeur: unknown): ReglePack | null {
  const p = objet(valeur);
  if (!p) return null;
  const id = p["id"];
  const prix = p["prix_centimes"];
  const lignes = p["lignes"];
  if (typeof id !== "string" || typeof prix !== "number" || !Array.isArray(lignes)) return null;
  const lues = lignes.flatMap((ligne) => {
    const l = objet(ligne);
    const categorieId = l?.["categorie_id"];
    const quantite = l?.["quantite"];
    const produits = l?.["produits"];
    if (typeof categorieId !== "string" || typeof quantite !== "number" || quantite < 1) return [];
    return [
      {
        categorieId,
        quantite,
        produits: Array.isArray(produits)
          ? produits.filter((x): x is string => typeof x === "string")
          : [],
      },
    ];
  });
  if (lues.length === 0) return null;
  const nom = p["nom"];
  return {
    id,
    nom: typeof nom === "string" && nom !== "" ? nom : "Pack",
    prixCentimes: prix,
    lignes: lues,
  };
}

/**
 * Les règles de packs enregistrées dans la commande : celles de tous les packs actifs ce jour-là,
 * sinon (anciennes commandes) celles des packs obtenus.
 */
export function lireRegles(packsRegles: unknown, packCopie: unknown): ReglePack[] {
  const lire = (liste: unknown) =>
    Array.isArray(liste)
      ? liste.flatMap((p) => {
          const regle = lireUneRegle(p);
          return regle ? [regle] : [];
        })
      : [];
  const toutes = lire(packsRegles);
  return toutes.length > 0 ? toutes : lire(packCopie);
}

/** Le code promo copié dans la commande ; null s'il n'y en a pas. */
export function lireCode(codeCopie: unknown): CodePromo | null {
  const c = objet(codeCopie);
  if (!c) return null;
  const code = c["code"];
  const type = c["type"];
  const valeur = c["valeur"];
  if (typeof code !== "string" || typeof valeur !== "number") return null;
  if (type !== "euros" && type !== "pourcent") return null;
  return { code, type, valeur, cumulPack: c["cumul_pack"] === true };
}

/** Les packs obtenus, tels qu'ils sont notés dans la commande. */
export function packsObtenus(
  packCopie: unknown,
): { nom: string; fois: number; remiseCentimes: number }[] {
  if (!Array.isArray(packCopie)) return [];
  return packCopie.flatMap((valeur) => {
    const p = objet(valeur);
    const nom = p?.["nom"];
    const fois = p?.["fois"];
    const remise = p?.["remise_centimes"];
    return typeof nom === "string" && typeof fois === "number" && typeof remise === "number"
      ? [{ nom, fois, remiseCentimes: remise }]
      : [];
  });
}

export type LigneCalcul = {
  /** Produit du catalogue ; null si le produit a été supprimé depuis. */
  produitId: string | null;
  categorieId: string | null;
  prixCentimes: number;
  quantite: number;
};

export type CalculCommande = {
  pieces: number;
  sousTotalCentimes: number;
  remisePackCentimes: number;
  packs: { id: string; nom: string; fois: number; remiseCentimes: number }[];
  remiseCodeCentimes: number;
  totalCentimes: number;
};

/**
 * Montants d'une commande modifiée. Les prix sont ceux des lignes (un article présent garde le sien),
 * le pack et le code suivent les règles copiées dans la commande, avec le même calcul que le panier.
 */
export function recalculerCommande(
  lignes: readonly LigneCalcul[],
  regles: readonly ReglePack[],
  code: CodePromo | null,
): CalculCommande {
  const pieces: Piece[] = [];
  lignes.forEach((ligne, rang) => {
    for (let n = 0; n < ligne.quantite; n++) {
      pieces.push({
        id: ligne.produitId ?? `ligne-${rang}`,
        categorieId: ligne.categorieId ?? "",
        prixCentimes: ligne.prixCentimes,
      });
    }
  });
  const packs: PackActif[] = regles.map((regle) => ({
    id: regle.id,
    nom: regle.nom,
    accroche: "",
    prixCentimes: regle.prixCentimes,
    afficher: true,
    economie: null,
    lignes: regle.lignes.map((l) => ({ ...l, enStock: true })),
  }));
  const sousTotalCentimes = pieces.reduce((somme, piece) => somme + piece.prixCentimes, 0);
  const remises = calculerPacks(pieces, packs);
  const apresPack = Math.max(0, sousTotalCentimes - remises.remiseCentimes);
  const refuse = code !== null && !code.cumulPack && remises.remiseCentimes > 0;
  const remiseCodeCentimes = code && !refuse ? remiseDuCode(code, apresPack) : 0;
  return {
    pieces: pieces.length,
    sousTotalCentimes,
    remisePackCentimes: sousTotalCentimes - apresPack,
    packs: remises.packs,
    remiseCodeCentimes,
    totalCentimes: Math.max(0, apresPack - remiseCodeCentimes),
  };
}

/** Les packs obtenus après recalcul, au format gardé dans la commande (avec leurs règles). */
export function copieDesPacks(calcul: CalculCommande, regles: readonly ReglePack[]) {
  return calcul.packs.map((obtenu) => {
    const regle = regles.find((r) => r.id === obtenu.id);
    return {
      id: obtenu.id,
      nom: obtenu.nom,
      fois: obtenu.fois,
      remise_centimes: obtenu.remiseCentimes,
      prix_centimes: regle?.prixCentimes ?? 0,
      lignes: (regle?.lignes ?? []).map((l) => ({
        categorie_id: l.categorieId,
        quantite: l.quantite,
        produits: l.produits,
      })),
    };
  });
}

export type ManqueStock = { nom: string; taille: string; demande: number; stock: number };

export function lireManques(valeur: unknown): ManqueStock[] {
  if (!Array.isArray(valeur)) return [];
  return valeur.flatMap((element) => {
    const m = objet(element);
    const nom = m?.["nom"];
    const taille = m?.["taille"];
    const demande = m?.["demande"];
    const stock = m?.["stock"];
    return typeof nom === "string" &&
      typeof taille === "string" &&
      typeof demande === "number" &&
      typeof stock === "number"
      ? [{ nom, taille, demande, stock }]
      : [];
  });
}

export const NOM_LANGUE: Record<string, string> = {
  fr: "Français",
  nl: "Néerlandais",
  en: "Anglais",
};
