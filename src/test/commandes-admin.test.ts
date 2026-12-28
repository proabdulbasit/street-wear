import { describe, expect, it } from "vitest";

import {
  ACTIONS,
  STATUTS,
  actionPermise,
  anciennete,
  copieDesPacks,
  filtreValide,
  lireCode,
  lireRegles,
  modifiable,
  motsDeRecherche,
  recalculerCommande,
  type ActionCommande,
} from "@/lib/commandes-admin";

const CH = "cat-chaussures";
const SA = "cat-sacs";
const VE = "cat-vetements";
const regles = lireRegles(
  [
    {
      id: "pack-1",
      nom: "COMBO DEAL",
      prix_centimes: 12000,
      lignes: [
        { categorie_id: CH, quantite: 1, produits: [] },
        { categorie_id: SA, quantite: 1, produits: [] },
        { categorie_id: VE, quantite: 1, produits: [] },
      ],
    },
  ],
  [],
);

describe("statuts d'une commande", () => {
  it("le tableau du propriétaire : statut de départ, statut d'arrivée et effet sur le stock", () => {
    expect(ACTIONS.valider).toMatchObject({ de: "a_valider", vers: "validee", stock: "baisse" });
    expect(ACTIONS.refuser).toMatchObject({ de: "a_valider", vers: "refusee", stock: "rien" });
    expect(ACTIONS.livrer).toMatchObject({ de: "validee", vers: "livree", stock: "rien" });
    expect(ACTIONS.annuler).toMatchObject({ de: "validee", vers: "annulee", stock: "revient" });
    // Le bouton « Annuler » qui suit « Valider » : la commande redevient à valider et le stock revient.
    expect(ACTIONS.devalider).toMatchObject({ de: "validee", vers: "a_valider", stock: "revient" });
  });

  it("refuser et annuler rendent une utilisation du code promo, pas les autres", () => {
    const rendent = (Object.keys(ACTIONS) as ActionCommande[]).filter((a) => ACTIONS[a].rendCode);
    expect(rendent.sort()).toEqual(["annuler", "refuser"]);
  });

  it("tout autre changement est refusé", () => {
    const permis = STATUTS.flatMap((statut) =>
      (Object.keys(ACTIONS) as ActionCommande[])
        .filter((action) => actionPermise(statut, action))
        .map((action) => `${statut}>${action}`),
    );
    expect(permis.sort()).toEqual(
      [
        "a_valider>refuser",
        "a_valider>valider",
        "validee>annuler",
        "validee>devalider",
        "validee>livrer",
      ].sort(),
    );
  });

  it("une commande se modifie seulement à valider ou validée", () => {
    expect(STATUTS.filter(modifiable)).toEqual(["a_valider", "validee"]);
  });

  it("le filtre « Annulées » contient aussi les refusées ; un filtre inconnu revient à « À valider »", () => {
    expect(filtreValide("annulees")).toBe("annulees");
    expect(filtreValide("n'importe quoi")).toBe("a_valider");
  });
});

describe("ancienneté et recherche", () => {
  const maintenant = Date.parse("2026-12-25T14:00:00Z");
  it("« il y a 5 min »", () => {
    expect(anciennete("2026-12-25T13:55:00Z", maintenant)).toBe("il y a 5 min");
    expect(anciennete("2026-12-25T13:59:40Z", maintenant)).toBe("à l'instant");
    expect(anciennete("2026-12-25T11:00:00Z", maintenant)).toBe("il y a 3 h");
    expect(anciennete("2026-12-23T11:00:00Z", maintenant)).toBe("il y a 2 j");
  });

  it("un numéro de commande, avec ou sans #, cherche ce numéro", () => {
    expect(motsDeRecherche("#1042")).toEqual({ mots: "1042", numero: 1042 });
    expect(motsDeRecherche(" Sarah ")).toEqual({ mots: "Sarah", numero: null });
    expect(motsDeRecherche("a,b%(c)").mots).toBe("a b c");
  });
});

describe("recalcul d'une commande modifiée", () => {
  it("les articles gardent le prix de la commande, sans pack ni code", () => {
    const calcul = recalculerCommande(
      [
        { produitId: "p1", categorieId: CH, prixCentimes: 6000, quantite: 2 },
        { produitId: "p2", categorieId: SA, prixCentimes: 4500, quantite: 1 },
      ],
      [],
      null,
    );
    expect(calcul).toMatchObject({
      pieces: 3,
      sousTotalCentimes: 16500,
      remisePackCentimes: 0,
      totalCentimes: 16500,
    });
  });

  it("ajouter l'article qui complète le pack applique le pack enregistré dans la commande", () => {
    const avant = recalculerCommande(
      [
        { produitId: "p1", categorieId: CH, prixCentimes: 6000, quantite: 1 },
        { produitId: "p2", categorieId: SA, prixCentimes: 4500, quantite: 1 },
      ],
      regles,
      null,
    );
    expect(avant.totalCentimes).toBe(10500);
    const apres = recalculerCommande(
      [
        { produitId: "p1", categorieId: CH, prixCentimes: 6000, quantite: 1 },
        { produitId: "p2", categorieId: SA, prixCentimes: 4500, quantite: 1 },
        { produitId: "p3", categorieId: VE, prixCentimes: 6000, quantite: 1 },
      ],
      regles,
      null,
    );
    expect(apres).toMatchObject({
      sousTotalCentimes: 16500,
      remisePackCentimes: 4500,
      totalCentimes: 12000,
    });
    expect(copieDesPacks(apres, regles)[0]).toMatchObject({
      id: "pack-1",
      nom: "COMBO DEAL",
      fois: 1,
      remise_centimes: 4500,
      prix_centimes: 12000,
    });
  });

  it("retirer un article du pack retire la remise du pack", () => {
    const calcul = recalculerCommande(
      [
        { produitId: "p1", categorieId: CH, prixCentimes: 6000, quantite: 1 },
        { produitId: "p3", categorieId: VE, prixCentimes: 6000, quantite: 1 },
      ],
      regles,
      null,
    );
    expect(calcul).toMatchObject({ remisePackCentimes: 0, totalCentimes: 12000 });
  });

  it("le code enregistré se recalcule sur le nouveau montant", () => {
    const code = lireCode({ code: "ESSAI10", type: "pourcent", valeur: 10, cumul_pack: true });
    const calcul = recalculerCommande(
      [{ produitId: "p1", categorieId: CH, prixCentimes: 6000, quantite: 2 }],
      regles,
      code,
    );
    expect(calcul).toMatchObject({ remiseCodeCentimes: 1200, totalCentimes: 10800 });
  });

  it("un code non cumulable ne s'ajoute pas au pack devenu complet", () => {
    const code = lireCode({ code: "ESSAI5", type: "euros", valeur: 5, cumul_pack: false });
    const calcul = recalculerCommande(
      [
        { produitId: "p1", categorieId: CH, prixCentimes: 6000, quantite: 1 },
        { produitId: "p2", categorieId: SA, prixCentimes: 4500, quantite: 1 },
        { produitId: "p3", categorieId: VE, prixCentimes: 6000, quantite: 1 },
      ],
      regles,
      code,
    );
    expect(calcul).toMatchObject({
      remisePackCentimes: 4500,
      remiseCodeCentimes: 0,
      totalCentimes: 12000,
    });
  });

  it("un article dont le produit a été supprimé compte dans le total, pas dans un pack sans catégorie", () => {
    const calcul = recalculerCommande(
      [{ produitId: null, categorieId: null, prixCentimes: 5000, quantite: 2 }],
      regles,
      null,
    );
    expect(calcul).toMatchObject({ pieces: 2, totalCentimes: 10000, remisePackCentimes: 0 });
  });

  it("une ancienne commande sans règles complètes reprend celles des packs obtenus", () => {
    const anciennes = lireRegles(
      [],
      [
        {
          id: "pack-1",
          nom: "COMBO DEAL",
          fois: 1,
          remise_centimes: 4500,
          prix_centimes: 12000,
          lignes: [{ categorie_id: CH, quantite: 1, produits: [] }],
        },
      ],
    );
    expect(anciennes).toHaveLength(1);
    expect(lireCode(null)).toBeNull();
  });
});
