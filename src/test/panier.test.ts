import { describe, expect, it } from "vitest";

import { possessif } from "@/lib/catalogue";
import {
  ajouterAuPanier,
  barreDuPack,
  calculerPacks,
  calculerPanier,
  etapeCommande,
  piecesDuPanier,
  ecrirePanier,
  lirePanier,
  nombreDePieces,
  progressionPack,
  resteAAjouter,
  resumerPanier,
  type ArticlePublic,
  type CodePromo,
  type LignePanier,
  type PackActif,
} from "@/lib/panier";

const ID_PAIRE = "00000000-0000-4000-8000-000000000101";
const ID_SAC = "00000000-0000-4000-8000-000000000103";
const ID_SURVET = "00000000-0000-4000-8000-000000000105";
const paire = { id: ID_PAIRE, reference: "CH-001", taille: "41", nom: "Basket", prixCentimes: 5500, photo: null };
const sac = { id: ID_SAC, reference: "SA-001", taille: "UNIQUE", nom: "Sac", prixCentimes: 4500, photo: null };

function pack(id: string, nom: string, prixCentimes: number, categories: string[]): PackActif {
  return {
    id,
    nom,
    accroche: "Profite du",
    prixCentimes,
    afficher: true,
    economie: null,
    lignes: categories.map((categorieId) => ({ categorieId, quantite: 1, produits: [], enStock: true })),
  };
}

describe("ajout au panier", () => {
  it("même article et même taille : la quantité augmente", () => {
    let panier: LignePanier[] = ajouterAuPanier([], paire, 1, 5);
    panier = ajouterAuPanier(panier, paire, 2, 5);
    expect(panier).toHaveLength(1);
    expect(panier[0]?.quantite).toBe(3);
  });

  it("même article dans une autre taille : une ligne de plus", () => {
    const panier = ajouterAuPanier(ajouterAuPanier([], paire, 1, 5), { ...paire, taille: "42" }, 1, 5);
    expect(panier.map((l) => l.taille)).toEqual(["41", "42"]);
    expect(nombreDePieces(panier)).toBe(2);
  });

  it("la quantité ne dépasse jamais le stock disponible", () => {
    let panier = ajouterAuPanier([], paire, 4, 2);
    expect(panier[0]?.quantite).toBe(2);
    panier = ajouterAuPanier(panier, paire, 1, 2);
    expect(panier[0]?.quantite).toBe(2);
    expect(resteAAjouter(2, 2)).toBe(0);
    expect(resteAAjouter(5, 1)).toBe(4);
  });

  it("une taille épuisée ne s'ajoute pas", () => {
    expect(ajouterAuPanier([], paire, 1, 0)).toEqual([]);
  });
});

describe("panier enregistré sur l'appareil", () => {
  it("se relit tel qu'il a été enregistré", () => {
    const panier = ajouterAuPanier(ajouterAuPanier([], paire, 2, 5), sac, 1, 5);
    expect(lirePanier(ecrirePanier(panier))).toEqual(panier);
  });

  it("ignore un enregistrement abîmé ou trafiqué", () => {
    expect(lirePanier(null)).toEqual([]);
    expect(lirePanier("{pas du json")).toEqual([]);
    expect(lirePanier(JSON.stringify({ lignes: [{ ...paire, quantite: -3 }, { ...sac, id: "x", quantite: 1 }] }))).toEqual([]);
  });
});

describe("résumé calculé par le serveur", () => {
  const articles: ArticlePublic[] = [
    { id: ID_PAIRE, categorieId: "c-ch", prixCentimes: 5500, stocks: { "41": 1, "42": 0 } },
    { id: ID_SAC, categorieId: "c-sa", prixCentimes: 4500, stocks: { UNIQUE: 5 } },
    { id: ID_SURVET, categorieId: "c-ve", prixCentimes: 6000, stocks: { M: 3 } },
  ];
  const packFolie = pack("pack-folie", "PACK FOLIE", 12000, ["c-ch", "c-sa", "c-ve"]);

  it("deux sacs à 45 € : 2 pièces, 90 €", () => {
    const resume = resumerPanier([{ id: ID_SAC, taille: "UNIQUE", quantite: 2 }], articles, []);
    expect(resume).toEqual({ pieces: 2, totalCentimes: 9000, pack: null });
  });

  it("prix changé dans le panel : le total, la remise du pack et le code suivent le prix du serveur", () => {
    const P = "00000000-0000-4000-8000-000000000301";
    const S = "00000000-0000-4000-8000-000000000302";
    const V = "00000000-0000-4000-8000-000000000303";
    const demandes = [
      { id: P, taille: "41", quantite: 1 },
      { id: S, taille: "UNIQUE", quantite: 1 },
      { id: V, taille: "M", quantite: 1 },
    ];
    const prix = (paire: number): ArticlePublic[] => [
      { id: P, categorieId: "c-ch", prixCentimes: paire, stocks: { "41": 2 } },
      { id: S, categorieId: "c-sa", prixCentimes: 4000, stocks: { UNIQUE: 2 } },
      { id: V, categorieId: "c-ve", prixCentimes: 6000, stocks: { M: 2 } },
    ];
    const code: CodePromo = { code: "DIX", type: "pourcent", valeur: 10, cumulPack: true };
    // Sans pack : le total suit le prix, à la hausse comme à la baisse.
    expect(calculerPanier(demandes, prix(6000), []).totalCentimes).toBe(16000);
    expect(calculerPanier(demandes, prix(8000), []).totalCentimes).toBe(18000);
    expect(calculerPanier(demandes, prix(4500), []).totalCentimes).toBe(14500);
    // Pack complet à 120 € : la remise grandit avec le prix, le total reste celui du pack.
    const avant = calculerPanier(demandes, prix(6000), [packFolie], code);
    const apres = calculerPanier(demandes, prix(8000), [packFolie], code);
    expect([avant.remisePackCentimes, apres.remisePackCentimes]).toEqual([4000, 6000]);
    expect([avant.code?.remiseCentimes, apres.code?.remiseCentimes]).toEqual([1200, 1200]);
    expect(apres.totalCentimes).toBe(10800);
  });

  it("utilise le prix du serveur, pas celui gardé sur l'appareil", () => {
    const resume = resumerPanier([{ id: ID_PAIRE, taille: "41", quantite: 1 }], articles, []);
    expect(resume.totalCentimes).toBe(5500);
  });

  it("ne compte pas un produit retiré ni une taille épuisée, et ramène la quantité au stock", () => {
    const resume = resumerPanier(
      [
        { id: "00000000-0000-4000-8000-00000000dead", taille: "41", quantite: 1 },
        { id: ID_PAIRE, taille: "42", quantite: 1 },
        { id: ID_PAIRE, taille: "41", quantite: 3 },
      ],
      articles,
      [],
    );
    expect(resume).toEqual({ pieces: 1, totalCentimes: 5500, pack: null });
  });

  it("avancement du pack : une paire et un sac sur les trois pièces du pack", () => {
    const resume = resumerPanier(
      [
        { id: ID_PAIRE, taille: "41", quantite: 1 },
        { id: ID_SAC, taille: "UNIQUE", quantite: 2 },
      ],
      articles,
      [packFolie],
    );
    expect(resume.pack).toEqual({ nom: "PACK FOLIE", faits: 2, total: 3 });
  });

  it("aucun avancement si le panier ne contient rien du pack", () => {
    expect(progressionPack([{ id: ID_SAC, categorieId: "autre", quantite: 1 }], [packFolie])).toBeNull();
  });

  it("arrivé par la bulle du pack : son avancement est suivi même à zéro", () => {
    expect(resumerPanier([], [], [packFolie], "pack-folie").pack).toEqual({ nom: "PACK FOLIE", faits: 0, total: 3 });
    expect(resumerPanier([], [], [packFolie]).pack).toBeNull();
  });

  it("un pack limité à certains produits ne compte que ceux-là", () => {
    const limite: PackActif = {
      ...pack("limite", "Limité", 5000, []),
      lignes: [{ categorieId: "c-sa", quantite: 2, produits: ["autre-sac"], enStock: true }],
    };
    expect(progressionPack([{ id: ID_SAC, categorieId: "c-sa", quantite: 2 }], [limite])).toBeNull();
  });
});

describe("calcul du pack", () => {
  const P1 = "00000000-0000-4000-8000-000000000201";
  const P2 = "00000000-0000-4000-8000-000000000202";
  const S1 = "00000000-0000-4000-8000-000000000203";
  const V1 = "00000000-0000-4000-8000-000000000204";
  const articles: ArticlePublic[] = [
    { id: P1, categorieId: "ch", prixCentimes: 5000, stocks: { "41": 5 } },
    { id: P2, categorieId: "ch", prixCentimes: 7000, stocks: { "41": 5 } },
    { id: S1, categorieId: "sa", prixCentimes: 4000, stocks: { UNIQUE: 5 } },
    { id: V1, categorieId: "ve", prixCentimes: 6000, stocks: { M: 5 } },
  ];
  const folie = pack("folie", "PACK FOLIE", 12000, ["ch", "sa", "ve"]);
  const ligne = (id: string, quantite = 1) => ({
    id,
    taille: id === S1 ? "UNIQUE" : id === V1 ? "M" : "41",
    quantite,
  });

  it("remise = somme des prix des articles du pack − prix du pack : 50 + 40 + 60 − 120 = 30 €", () => {
    const calcul = calculerPanier([ligne(P1), ligne(S1), ligne(V1)], articles, [folie]);
    expect(calcul.sousTotalCentimes).toBe(15000);
    expect(calcul.remisePackCentimes).toBe(3000);
    expect(calcul.totalCentimes).toBe(12000);
    expect(calcul.packs).toEqual([{ id: "folie", nom: "PACK FOLIE", fois: 1, remiseCentimes: 3000 }]);
  });

  it("la remise n'est jamais négative : un pack plus cher que ses articles ne change rien", () => {
    const cher = pack("cher", "Cher", 20000, ["ch", "sa", "ve"]);
    const calcul = calculerPanier([ligne(P1), ligne(S1), ligne(V1)], articles, [cher]);
    expect(calcul.remisePackCentimes).toBe(0);
    expect(calcul.totalCentimes).toBe(15000);
  });

  it("un pack incomplet ne donne aucune remise", () => {
    expect(calculerPanier([ligne(P1), ligne(S1)], articles, [folie]).remisePackCentimes).toBe(0);
  });

  it("un pack peut compter plusieurs fois, et un article ne compte que dans un seul pack", () => {
    const deux = calculerPanier([ligne(P1, 2), ligne(S1, 2), ligne(V1, 2)], articles, [folie]);
    expect(deux.packs[0]?.fois).toBe(2);
    expect(deux.remisePackCentimes).toBe(6000);
    // Une paire en trop ne recompte pas le sac et le vêtement déjà utilisés.
    const une = calculerPanier([ligne(P1, 2), ligne(S1), ligne(V1)], articles, [folie]);
    expect(une.packs[0]?.fois).toBe(1);
    expect(une.remisePackCentimes).toBe(3000);
  });

  it("meilleure remise possible : le pack prend la paire la plus chère", () => {
    const calcul = calculerPanier([ligne(P1), ligne(P2), ligne(S1), ligne(V1)], articles, [folie]);
    expect(calcul.remisePackCentimes).toBe(7000 + 4000 + 6000 - 12000);
  });

  it("deux packs : chaque article sert au pack qui donne la meilleure remise totale", () => {
    const duo = pack("duo", "Duo", 9000, ["ch", "ch"]);
    const calcul = calculerPanier([ligne(P1, 2), ligne(P2), ligne(S1), ligne(V1)], articles, [duo, folie]);
    // PACK FOLIE avec la paire à 70 (50 € de remise) + Duo avec les deux paires à 50 (10 €).
    expect(calcul.remisePackCentimes).toBe(6000);
    expect(calculerPacks(piecesDuPanier([ligne(P1, 2)], articles), [duo, folie]).remiseCentimes).toBe(1000);
  });

  it("un pack limité à certains produits ignore les autres", () => {
    const limite: PackActif = {
      ...folie,
      lignes: folie.lignes.map((l) => (l.categorieId === "ch" ? { ...l, produits: [P2] } : l)),
    };
    expect(calculerPanier([ligne(P1), ligne(S1), ligne(V1)], articles, [limite]).remisePackCentimes).toBe(0);
    expect(calculerPanier([ligne(P2), ligne(S1), ligne(V1)], articles, [limite]).remisePackCentimes).toBe(5000);
  });

  it("la barre du bas affiche le total avec la remise", () => {
    expect(resumerPanier([ligne(P1), ligne(S1), ligne(V1)], articles, [folie]).totalCentimes).toBe(12000);
  });

  describe("barre du pack", () => {
    const barre = (demandes: ReturnType<typeof ligne>[], packs: PackActif[] = [folie]) => {
      const pieces = piecesDuPanier(demandes, articles);
      return barreDuPack(pieces, packs, calculerPacks(pieces, packs).packs);
    };

    it("au moins 2 articles manquants : début, avec « Choisir »", () => {
      const b = barre([ligne(P1)]);
      expect(b?.etat).toBe("debut");
      expect(b?.ronds.map((r) => r.produit !== null)).toEqual([true, false, false]);
    });

    it("1 article manquant : « Plus qu'un sac »", () => {
      const b = barre([ligne(P1), ligne(V1)]);
      expect(b?.etat).toBe("reste");
      expect(b?.ronds.find((r) => r.produit === null)?.categorieId).toBe("sa");
    });

    it("pack complet : − 30 €", () => {
      const b = barre([ligne(P1), ligne(S1), ligne(V1)]);
      expect(b?.etat).toBe("complet");
      expect(b?.remiseCentimes).toBe(3000);
    });

    it("plusieurs packs actifs : celui que le client est le plus près de compléter", () => {
      const duo = pack("duo", "Duo sacs", 7000, ["sa", "sa"]);
      expect(barre([ligne(P1), ligne(V1)], [duo, folie])?.pack.id).toBe("folie");
      expect(barre([ligne(S1)], [folie, duo])?.pack.id).toBe("duo");
    });

    it("aucun pack actif, ou pack impossible faute de stock : pas de barre", () => {
      expect(barre([ligne(P1)], [])).toBeNull();
      const sansSac: PackActif = {
        ...folie,
        lignes: folie.lignes.map((l) => (l.categorieId === "sa" ? { ...l, enStock: false } : l)),
      };
      expect(barre([ligne(P1)], [sansSac])).toBeNull();
      // Le sac est déjà dans le panier : le pack reste possible.
      expect(barre([ligne(P1), ligne(S1)], [sansSac])?.etat).toBe("reste");
    });

    it("un pack non affiché dans le panier donne sa remise sans barre", () => {
      const discret = { ...folie, afficher: false };
      expect(barre([ligne(P1), ligne(S1), ligne(V1)], [discret])).toBeNull();
      expect(calculerPanier([ligne(P1), ligne(S1), ligne(V1)], articles, [discret]).remisePackCentimes).toBe(3000);
    });
  });

  describe("code promo", () => {
    const merci: CodePromo = { code: "MERCI5", type: "euros", valeur: 5, cumulPack: true };
    const bienvenue: CodePromo = { code: "BIENVENUE10", type: "pourcent", valeur: 10, cumulPack: false };

    it("la remise du code s'applique après celle du pack", () => {
      const calcul = calculerPanier([ligne(P1), ligne(S1), ligne(V1)], articles, [folie], merci);
      expect(calcul.code).toEqual({ code: "MERCI5", remiseCentimes: 500, refuse: false });
      expect(calcul.totalCentimes).toBe(15000 - 3000 - 500);
      const pourcent = calculerPanier([ligne(P1), ligne(S1), ligne(V1)], articles, [folie], { ...bienvenue, cumulPack: true });
      expect(pourcent.code?.remiseCentimes).toBe(1200);
    });

    it("code non cumulable avec un pack complet : le client garde la remise du pack", () => {
      const calcul = calculerPanier([ligne(P1), ligne(S1), ligne(V1)], articles, [folie], bienvenue);
      expect(calcul.code).toEqual({ code: "BIENVENUE10", remiseCentimes: 0, refuse: true });
      expect(calcul.totalCentimes).toBe(12000);
    });

    it("sans pack complet, le code non cumulable s'applique : 10 % de 90 € = 9 €", () => {
      const calcul = calculerPanier([ligne(P1), ligne(S1)], articles, [folie], bienvenue);
      expect(calcul.code).toEqual({ code: "BIENVENUE10", remiseCentimes: 900, refuse: false });
      expect(calcul.totalCentimes).toBe(8100);
    });

    it("le total ne descend jamais sous 0", () => {
      const calcul = calculerPanier([ligne(S1)], articles, [], { ...merci, valeur: 500 });
      expect(calcul.code?.remiseCentimes).toBe(4000);
      expect(calcul.totalCentimes).toBe(0);
    });
  });
});

describe("bouton du bas", () => {
  const pret = { vendu: false, mode: "retrait" as const, ville: true, pieces: 1, minimumLivraison: 2, prenom: "Sam" };

  it("retrait : la ville d'abord, puis le prénom, puis l'envoi", () => {
    expect(etapeCommande({ ...pret, ville: false, prenom: "" })).toBe("ville");
    expect(etapeCommande({ ...pret, prenom: "  " })).toBe("prenom");
    expect(etapeCommande(pret)).toBeNull();
  });

  it("livraison à partir de 2 articles", () => {
    expect(etapeCommande({ ...pret, mode: "livraison", ville: false, pieces: 1 })).toBe("article");
    expect(etapeCommande({ ...pret, mode: "livraison", ville: false, pieces: 2 })).toBeNull();
  });

  it("un article épuisé se remplace avant tout", () => {
    expect(etapeCommande({ ...pret, vendu: true, ville: false })).toBe("remplacer");
  });
});

describe("mots de la fenêtre de choix", () => {
  it("« Choisis ton sac », « Choisis ta paire »", () => {
    expect(possessif("un sac", "fr")).toBe("ton sac");
    expect(possessif("une paire", "fr")).toBe("ta paire");
    expect(possessif("une écharpe", "fr")).toBe("ton écharpe");
    expect(possessif("een paar", "nl")).toBe("je paar");
    expect(possessif("", "fr")).toBe("");
  });
});
