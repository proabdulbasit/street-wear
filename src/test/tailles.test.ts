import { describe, expect, it } from "vitest";
import { confirmationTaille, erreurTaille, normaliserTaille, ordonnerTailles } from "@/lib/tailles";

describe("tailles propres au produit", () => {
  it("nettoie les espaces et met les lettres en majuscules", () => {
    expect(normaliserTaille("  xxl  ")).toBe("XXL");
    expect(normaliserTaille(" 42   2/3 ")).toBe("42 2/3");
  });
  it("refuse une taille vide", () => {
    expect(erreurTaille("   ", [])).not.toBeNull();
  });
  it("accepte 12 caractères mais refuse plus de 12", () => {
    expect(erreurTaille("ABCDEFGHIJKL", [])).toBeNull();
    expect(erreurTaille("ABCDEFGHIJKLM", [])).not.toBeNull();
  });
  it("refuse xxl si XXL existe", () => {
    expect(erreurTaille(" xxl ", ["XXL"])).not.toBeNull();
  });
  it("ordonne les tailles de vêtements", () => {
    expect(ordonnerTailles(["4XL", "XXL", "XL", "L", "XS", "3XL", "M", "S"])).toEqual([
      "XS",
      "S",
      "M",
      "L",
      "XL",
      "XXL",
      "3XL",
      "4XL",
    ]);
  });
  it("ordonne les pointures, demi-pointures et fractions numériquement", () => {
    expect(ordonnerTailles(["47", "43", "42 2/3", "42.5", "42", "42 1/3"])).toEqual([
      "42",
      "42 1/3",
      "42.5",
      "42 2/3",
      "43",
      "47",
    ]);
  });
  it("confirme sans annoncer de pièce retirée si le stock est à zéro", () => {
    expect(confirmationTaille("XXL", 0)).toBe("Supprimer la taille XXL ?");
  });
  it("annonce combien de pièces seront retirées si le stock est positif", () => {
    expect(confirmationTaille("42.5", 2)).toContain("2 pièces seront retirées");
    expect(confirmationTaille("XXL", 1)).toContain("1 pièce sera retirée");
  });
});
