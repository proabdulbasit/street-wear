import { describe, expect, it } from "vitest";

import {
  changementsStock,
  etatProduit,
  etatStock,
  lireConflits,
  manquePublication,
  phraseManque,
  prixDuLot,
  resoudreConflits,
  stockPerdu,
} from "@/lib/produits";

describe("bientôt épuisé", () => {
  it("une taille est basse à 1 pièce avec le seuil de départ, épuisée à 0", () => {
    expect(etatStock(0, 1)).toBe("epuise");
    expect(etatStock(1, 1)).toBe("bas");
    expect(etatStock(2, 1)).toBe("ok");
  });

  it("le seuil vient du réglage", () => {
    expect(etatStock(3, 3)).toBe("bas");
    expect(etatStock(4, 3)).toBe("ok");
  });

  it("un produit est bientôt épuisé dès qu'une taille a 1 pièce", () => {
    expect(etatProduit(["40", "41", "42"], { "40": 2, "41": 1, "42": 0 }, 1)).toBe("bas");
    expect(etatProduit(["40", "41"], { "40": 2, "41": 0 }, 1)).toBe("ok");
    expect(etatProduit(["40", "41"], { "40": 0 }, 1)).toBe("epuise");
  });
});

describe("enregistrement du stock", () => {
  it("n'envoie que les tailles changées, avec la valeur lue", () => {
    expect(
      changementsStock(["40", "41", "42"], { "40": 2, "41": 1 }, { "40": 2, "41": 4, "42": 0 }),
    ).toEqual([{ taille: "41", attendu: 1, nouveau: 4 }]);
  });

  it("enregistrer sans toucher au stock n'envoie aucune taille", () => {
    expect(changementsStock(["40", "41"], { "40": 2, "41": 1 }, { "40": 2, "41": 1 })).toEqual([]);
  });

  it("« Garder la nouvelle » abandonne ma valeur, « Mettre la mienne » la garde", () => {
    const conflits = [{ taille: "41", attendu: 3, actuel: 2, voulu: 5 }];
    const lus = { "40": 1, "41": 3 };
    const saisis = { "40": 4, "41": 5 };
    const garder = resoudreConflits(lus, saisis, conflits, "garder");
    expect(changementsStock(["40", "41"], garder.lus, garder.saisis)).toEqual([
      { taille: "40", attendu: 1, nouveau: 4 },
    ]);
    const mettre = resoudreConflits(lus, saisis, conflits, "mettre");
    expect(changementsStock(["40", "41"], mettre.lus, mettre.saisis)).toEqual([
      { taille: "40", attendu: 1, nouveau: 4 },
      { taille: "41", attendu: 2, nouveau: 5 },
    ]);
  });

  it("lit les conflits renvoyés par la base", () => {
    expect(
      lireConflits([{ taille: "41", attendu: 3, actuel: 2, voulu: 5 }, { taille: 4 }, null]),
    ).toEqual([{ taille: "41", attendu: 3, actuel: 2, voulu: 5 }]);
    expect(lireConflits(null)).toEqual([]);
  });
});

describe("publication", () => {
  it("dit ce qui manque pour afficher un produit", () => {
    expect(manquePublication({ nom: "Basket", prixCentimes: 5500, nombrePhotos: 1 })).toEqual([]);
    expect(manquePublication({ nom: "Basket", prixCentimes: 0, nombrePhotos: 0 })).toEqual([
      "photo",
      "prix",
    ]);
    expect(phraseManque(["photo", "prix"])).toBe("une photo et un prix");
    expect(phraseManque(["photo", "titre", "prix"])).toBe("une photo, un titre et un prix");
    expect(phraseManque(["prix"])).toBe("un prix");
  });
});

describe("changement de catégorie", () => {
  it("montre les tailles avec du stock que la nouvelle catégorie ne propose pas", () => {
    expect(stockPerdu({ "40": 2, "41": 0, "42": 1 }, ["UNIQUE"])).toEqual([
      { taille: "40", quantite: 2 },
      { taille: "42", quantite: 1 },
    ]);
    expect(stockPerdu({ "40": 2 }, ["40", "41"])).toEqual([]);
  });
});

describe("prix sur plusieurs produits", () => {
  it("même prix, baisse ou hausse", () => {
    expect(prixDuLot(6000, "fixe", 5500)).toBe(5500);
    expect(prixDuLot(6000, "baisse", 1000)).toBe(5000);
    expect(prixDuLot(6000, "hausse", 1000)).toBe(7000);
  });

  it("refuse un prix à zéro ou en dessous", () => {
    expect(prixDuLot(1000, "baisse", 1000)).toBeNull();
    expect(prixDuLot(1000, "baisse", 2500)).toBeNull();
  });
});
