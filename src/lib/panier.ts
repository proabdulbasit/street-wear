// Règles du panier, sans accès au backend ni à l'appareil : utilisables partout et testées.
// Le panier enregistré sur l'appareil ne sert qu'à l'affichage ; les montants viennent du serveur.

import { calculePromos, ligneRestreinte } from "./promos";
import { MAX_LIGNES_PANIER, MAX_PAR_LIGNE, nombreDePieces, type LignePanier } from "./panier-format";
export { CLE_PANIER, MAX_LIGNES_PANIER, MAX_PAR_LIGNE, lirePanier, ecrirePanier, nombreDePieces, type LignePanier } from "./panier-format";

/** Ce que le navigateur envoie au serveur : des identifiants et des quantités, jamais de prix. */
export type DemandePanier = { id: string; taille: string; quantite: number };

/** Ce que le serveur sait d'un article encore visible : prix actuel et stock (plafonné) par taille. */
export type ArticlePublic = {
  id: string;
  categorieId: string;
  prixCentimes: number;
  stocks: Record<string, number>;
};

/** Une ligne d'un pack : tant de pièces d'une catégorie, parmi tous ses produits ou une liste précise. */
export type LignePack = {
  categorieId: string;
  quantite: number;
  /** Produits encore visibles ; vide ne lève jamais une restriction. */
  produits: string[];
  /** Vrai quand la ligne avait une liste de produits autorisés, même si elle est maintenant vide. */
  restreint?: boolean;
  /** Faux si plus aucun produit de cette ligne n'est en stock : le pack ne peut plus être complété. */
  enStock: boolean;
};

export type PackActif = {
  reglagesBarre?: import("./barres-panier").ReglagesBarre;
  id: string;
  nom: string;
  accroche: string;
  prixCentimes: number;
  /** Faux : la remise s'applique mais le pack n'est pas annoncé dans le panier. */
  afficher: boolean;
  /** Économie possible avec les prix du moment, de la plus petite à la plus grande ; null si inconnue. */
  economie: { mini: number; maxi: number } | null;
  lignes: LignePack[];
};

/** Un code promo accepté par le serveur. `valeur` : euros entiers ou pourcentage. */
export type CodePromo = { code: string; type: "euros" | "pourcent"; valeur: number; cumulPack: boolean };

/** Une pièce du panier, prête pour le calcul : une ligne de quantité 3 donne trois pièces. */
export type Piece = { id: string; categorieId: string; prixCentimes: number };

export type CalculPanier = {
  pieces: number;
  sousTotalCentimes: number;
  /** Packs obtenus, avec le nombre de fois et la remise de chacun. */
  packs: { id: string; nom: string; fois: number; remiseCentimes: number }[];
  remisePackCentimes: number;
  /** `refuse` : le code ne se cumule pas avec un pack complet, le client garde la remise du pack. */
  code: { code: string; remiseCentimes: number; refuse: boolean } | null;
  totalCentimes: number;
};

/** Ce que la barre noire du pack affiche. */
export type BarrePack = {
  pack: PackActif;
  etat: "debut" | "reste" | "complet";
  /** Un rond par pièce du pack ; `produit` est l'article du panier qui le remplit, sinon null. */
  ronds: { ligne: number; categorieId: string; produit: string | null }[];
  manquants: number;
  remiseCentimes: number;
};

export type ResumePanier = {
  pieces: number;
  totalCentimes: number;
  pack: { nom: string; faits: number; total: number } | null;
};

export function quantiteDansPanier(lignes: readonly LignePanier[], id: string, taille: string): number {
  return lignes.find((l) => l.id === id && l.taille === taille)?.quantite ?? 0;
}

/** Combien de pièces on peut encore ajouter : le stock disponible moins ce qui est déjà dans le panier. */
export function resteAAjouter(disponible: number, dejaDansPanier: number): number {
  return Math.max(0, Math.min(disponible, MAX_PAR_LIGNE) - dejaDansPanier);
}

/**
 * Ajoute un article. Même article et même taille : la quantité augmente, sans dépasser le stock disponible.
 * Renvoie le même panier si rien ne peut être ajouté.
 */
export function ajouterAuPanier(
  lignes: readonly LignePanier[],
  article: Omit<LignePanier, "quantite">,
  quantite: number,
  disponible: number,
): LignePanier[] {
  const deja = quantiteDansPanier(lignes, article.id, article.taille);
  const ajout = Math.min(Math.max(0, Math.floor(quantite)), resteAAjouter(disponible, deja));
  if (ajout <= 0) return [...lignes];
  if (deja > 0) {
    return lignes.map((l) =>
      l.id === article.id && l.taille === article.taille ? { ...article, quantite: deja + ajout } : l,
    );
  }
  if (lignes.length >= MAX_LIGNES_PANIER) return [...lignes];
  return [...lignes, { ...article, quantite: ajout }];
}

/**
 * Avancement du pack le plus avancé parmi ceux que le panier a commencés ; null si aucun.
 * Si le client arrive par la bulle d'un pack (`voulu`), c'est ce pack qui est suivi, même à zéro.
 */
export function progressionPack(
  pieces: readonly { id: string; categorieId: string; quantite: number }[],
  packs: readonly PackActif[],
  voulu?: string,
): ResumePanier["pack"] {
  let meilleur: ResumePanier["pack"] = null;
  for (const pack of packs) {
    if (!pack.afficher && pack.id !== voulu) continue;
    let faits = 0;
    let total = 0;
    for (const ligne of pack.lignes) {
      const dansPanier = nombreDePieces(
        pieces.filter(
          (p) =>
            p.categorieId === ligne.categorieId &&
            (!ligneRestreinte(ligne) || ligne.produits.includes(p.id)),
        ),
      );
      faits += Math.min(ligne.quantite, dansPanier);
      total += ligne.quantite;
    }
    if (total === 0) continue;
    if (pack.id === voulu) return { nom: pack.nom, faits, total };
    if (faits === 0) continue;
    if (!meilleur || faits / total > meilleur.faits / meilleur.total) {
      meilleur = { nom: pack.nom, faits, total };
    }
  }
  return meilleur;
}

/**
 * Pièces valables d'un panier, avec les prix et le stock du serveur.
 * Un article qui n'est plus visible ou dont la taille est épuisée ne compte pas ;
 * une quantité plus grande que le stock est ramenée au stock.
 */
export function piecesDuPanier(demandes: readonly DemandePanier[], articles: readonly ArticlePublic[]): Piece[] {
  const pieces: Piece[] = [];
  for (const demande of demandes) {
    const article = articles.find((a) => a.id === demande.id);
    const quantite = Math.min(demande.quantite, article?.stocks[demande.taille] ?? 0);
    if (!article) continue;
    for (let n = 0; n < quantite; n++) {
      pieces.push({ id: article.id, categorieId: article.categorieId, prixCentimes: article.prixCentimes });
    }
  }
  return pieces;
}

function convient(piece: Piece, ligne: LignePack): boolean {
  return piece.categorieId === ligne.categorieId && (!ligneRestreinte(ligne) || ligne.produits.includes(piece.id));
}

/** Les lignes limitées à quelques produits se servent d'abord : elles ont le moins de choix. */
function ordreDesLignes(pack: PackActif): number[] {
  const choix = (l: LignePack) => (ligneRestreinte(l) ? l.produits.length : Number.MAX_SAFE_INTEGER);
  return pack.lignes.map((_, rang) => rang).sort((a, b) => choix(pack.lignes[a]!) - choix(pack.lignes[b]!) || a - b);
}

/**
 * Compose le pack une fois avec les pièces les plus chères qui conviennent (triées du plus cher au moins cher).
 * Renvoie les pièces restantes et la somme des pièces prises ; null s'il manque une pièce.
 */
function composerUneFois(pieces: readonly Piece[], pack: PackActif): { reste: Piece[]; somme: number } | null {
  if (pack.lignes.length === 0) return null;
  const reste = [...pieces];
  let somme = 0;
  for (const rang of ordreDesLignes(pack)) {
    const ligne = pack.lignes[rang]!;
    for (let n = 0; n < ligne.quantite; n++) {
      const place = reste.findIndex((piece) => convient(piece, ligne));
      if (place < 0) return null;
      somme += reste[place]!.prixCentimes;
      reste.splice(place, 1);
    }
  }
  return { reste, somme };
}

const MAX_ESSAIS_PACKS = 4000;

/**
 * LA règle des packs, la seule : utilisée par le serveur, et par le navigateur pour son estimation.
 * - remise d'un pack = somme des prix de ses articles − prix du pack, jamais négative ;
 * - un article ne compte que dans un seul pack ; un pack peut compter plusieurs fois ;
 * - le client obtient la meilleure remise : toutes les suites de packs possibles sont essayées.
 */
export function calculerPacks(
  pieces: readonly Piece[],
  packs: readonly PackActif[],
): { remiseCentimes: number; packs: CalculPanier["packs"] } {
  if(packs.every(p=>p.lignes.every(l=>!ligneRestreinte(l)))){
    const resultat=calculePromos(pieces.map(p=>({id:p.id,categorieId:p.categorieId,prix:p.prixCentimes,photo:""})),packs.map(p=>({id:p.id,nom:p.nom,prix:p.prixCentimes,lignes:p.lignes})),[]);
    return {remiseCentimes:resultat.remise,packs:resultat.promos.filter(p=>p.fois>0&&p.remise>0).map(p=>({id:p.pack.id,nom:p.pack.nom,fois:p.fois,remiseCentimes:p.remise}))};
  }
  // Les anciens packs limités à des références gardent leurs restrictions.
  const triees = [...pieces].sort((a, b) => b.prixCentimes - a.prixCentimes);
  let meilleure: { total: number; suite: { rang: number; remise: number }[] } = { total: 0, suite: [] };
  let essais = 0;
  const chercher = (reste: readonly Piece[], suite: { rang: number; remise: number }[], total: number) => {
    if (total > meilleure.total) meilleure = { total, suite };
    packs.forEach((pack, rang) => {
      if (essais >= MAX_ESSAIS_PACKS) return;
      const essai = composerUneFois(reste, pack);
      const remise = essai ? essai.somme - pack.prixCentimes : 0;
      if (!essai || remise <= 0) return;
      essais++;
      chercher(essai.reste, [...suite, { rang, remise }], total + remise);
    });
  };
  chercher(triees, [], 0);
  const obtenus: CalculPanier["packs"] = [];
  for (const { rang, remise } of meilleure.suite) {
    const pack = packs[rang]!;
    const deja = obtenus.find((p) => p.id === pack.id);
    if (deja) {
      deja.fois++;
      deja.remiseCentimes += remise;
    } else obtenus.push({ id: pack.id, nom: pack.nom, fois: 1, remiseCentimes: remise });
  }
  return { remiseCentimes: meilleure.total, packs: obtenus };
}

/** Remise d'un code, appliquée après celle du pack, sans jamais dépasser ce qui reste à payer. */
export function remiseDuCode(code: CodePromo, resteCentimes: number): number {
  const brute = code.type === "euros" ? code.valeur * 100 : Math.round((resteCentimes * code.valeur) / 100);
  return Math.max(0, Math.min(resteCentimes, brute));
}

/** Sous-total, remises et total d'un panier. Le total ne descend jamais sous 0. */
export function calculerPanier(
  demandes: readonly DemandePanier[],
  articles: readonly ArticlePublic[],
  packs: readonly PackActif[],
  code: CodePromo | null = null,
): CalculPanier {
  const pieces = piecesDuPanier(demandes, articles);
  const sousTotalCentimes = pieces.reduce((somme, piece) => somme + piece.prixCentimes, 0);
  const remises = calculerPacks(pieces, packs);
  const apresPack = Math.max(0, sousTotalCentimes - remises.remiseCentimes);
  // Un code non cumulable ne s'ajoute pas à un pack complet : le client garde la remise du pack.
  const refuse = code !== null && !code.cumulPack && remises.remiseCentimes > 0;
  const remiseCode = code && !refuse ? remiseDuCode(code, apresPack) : 0;
  return {
    pieces: pieces.length,
    sousTotalCentimes,
    packs: remises.packs,
    remisePackCentimes: sousTotalCentimes - apresPack,
    code: code ? { code: code.code, remiseCentimes: remiseCode, refuse } : null,
    totalCentimes: Math.max(0, apresPack - remiseCode),
  };
}

/**
 * Le pack à annoncer dans le panier : celui que le client est le plus près de compléter.
 * Un pack qu'on ne peut plus compléter faute de stock n'est pas annoncé ; null s'il n'y en a aucun.
 */
export function barreDuPack(
  pieces: readonly Piece[],
  packs: readonly PackActif[],
  obtenus: CalculPanier["packs"],
): BarrePack | null {
  const triees = [...pieces].sort((a, b) => b.prixCentimes - a.prixCentimes);
  let choisie: BarrePack | null = null;
  for (const pack of packs) {
    if (!pack.afficher || pack.lignes.length === 0) continue;
    const reste = [...triees];
    const remplis = pack.lignes.map(() => [] as string[]);
    for (const rang of ordreDesLignes(pack)) {
      const ligne = pack.lignes[rang]!;
      for (let n = 0; n < ligne.quantite; n++) {
        const place = reste.findIndex((piece) => convient(piece, ligne));
        if (place < 0) break;
        remplis[rang]!.push(reste[place]!.id);
        reste.splice(place, 1);
      }
    }
    const ronds = pack.lignes.flatMap((ligne, rang) =>
      Array.from({ length: ligne.quantite }, (_, n) => ({
        ligne: rang,
        categorieId: ligne.categorieId,
        produit: remplis[rang]![n] ?? null,
      })),
    );
    const manquants = ronds.filter((rond) => rond.produit === null).length;
    if (ronds.some((rond) => rond.produit === null && !pack.lignes[rond.ligne]!.enStock)) continue;
    if (choisie && choisie.manquants <= manquants) continue;
    choisie = {
      pack,
      etat: manquants === 0 ? "complet" : manquants === 1 ? "reste" : "debut",
      ronds,
      manquants,
      remiseCentimes: obtenus.find((p) => p.id === pack.id)?.remiseCentimes ?? 0,
    };
  }
  return choisie;
}

export type EtapeCommande = "remplacer" | "ville" | "article" | "prenom";

/** Ce qui manque encore avant d'envoyer la commande, dans l'ordre où le bouton du bas le demande ; null si tout est prêt. */
export function etapeCommande(etat: {
  vendu: boolean;
  mode: "retrait" | "livraison" | null;
  ville: boolean;
  pieces: number;
  minimumLivraison: number;
  prenom: string;
}): EtapeCommande | null {
  if (etat.vendu) return "remplacer";
  if (etat.mode === "retrait" && !etat.ville) return "ville";
  if (etat.mode === "livraison" && etat.pieces < etat.minimumLivraison) return "article";
  if (etat.prenom.trim() === "") return "prenom";
  return null;
}

/**
 * Nombre de pièces et montant d'un panier (remise des packs déduite), avec les prix et le stock du serveur.
 */
export function resumerPanier(
  demandes: readonly DemandePanier[],
  articles: readonly ArticlePublic[],
  packs: readonly PackActif[],
  packVoulu?: string,
): ResumePanier {
  const pieces = piecesDuPanier(demandes, articles);
  const comptes = pieces.map((piece) => ({ id: piece.id, categorieId: piece.categorieId, quantite: 1 }));
  return {
    pieces: pieces.length,
    totalCentimes: calculerPanier(demandes, articles, packs).totalCentimes,
    pack: progressionPack(comptes, packs, packVoulu),
  };
}
