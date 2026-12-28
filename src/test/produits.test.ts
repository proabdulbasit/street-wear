import { describe, expect, it } from "vitest";

import {
  attenteApresEchecs,
  centimesVersTexte,
  eurosVersCentimes,
  formaterPrix,
  peutPublier,
  quantiteValide,
  resumeStock,
} from "@/lib/produits";

describe("prix en centimes", () => {
  it("convertit un prix saisi en euros", () => {
    expect(eurosVersCentimes("59,90")).toBe(5990);
    expect(eurosVersCentimes("59.9")).toBe(5990);
    expect(eurosVersCentimes("120")).toBe(12000);
    expect(eurosVersCentimes(" 55 € ")).toBe(5500);
  });

  it("refuse ce qui n'est pas un prix", () => {
    expect(eurosVersCentimes("")).toBeNull();
    expect(eurosVersCentimes("abc")).toBeNull();
    expect(eurosVersCentimes("-5")).toBeNull();
    expect(eurosVersCentimes("5,999")).toBeNull();
  });

  it("affiche un prix", () => {
    expect(centimesVersTexte(5990)).toBe("59,90");
    expect(formaterPrix(12000)).toBe("120 €");
    expect(formaterPrix(5505)).toBe("55,05 €");
  });
});

describe("publication d'un produit", () => {
  it("demande une photo, un titre et un prix", () => {
    expect(peutPublier({ nom: "Basket", prixCentimes: 5500, nombrePhotos: 1 })).toBe(true);
    expect(peutPublier({ nom: "Basket", prixCentimes: 5500, nombrePhotos: 0 })).toBe(false);
    expect(peutPublier({ nom: "  ", prixCentimes: 5500, nombrePhotos: 1 })).toBe(false);
    expect(peutPublier({ nom: "Basket", prixCentimes: null, nombrePhotos: 1 })).toBe(false);
    expect(peutPublier({ nom: "Basket", prixCentimes: 0, nombrePhotos: 1 })).toBe(false);
  });
});

describe("stock", () => {
  it("résume le stock par taille dans l'ordre de la catégorie", () => {
    expect(resumeStock(["40", "41", "42"], { "42": 0, "40": 2, "41": 1 })).toBe("40·2  41·1  42·0");
  });

  it("donne une seule quantité pour les sacs", () => {
    expect(resumeStock(["UNIQUE"], { UNIQUE: 8 })).toBe("Stock·8");
  });

  it("garde une quantité entière entre 0 et 999", () => {
    expect(quantiteValide("12")).toBe(12);
    expect(quantiteValide("")).toBe(0);
    expect(quantiteValide("-3")).toBe(3);
    expect(quantiteValide("5000")).toBe(999);
  });
});

describe("essais de connexion", () => {
  it("impose une attente qui double à partir du 5e échec", () => {
    expect(attenteApresEchecs(4)).toBe(0);
    expect(attenteApresEchecs(5)).toBe(30);
    expect(attenteApresEchecs(6)).toBe(60);
    expect(attenteApresEchecs(20)).toBe(600);
  });
});
