import { describe, expect, it } from "vitest";

import { couperBulle, etatBulle, piecesManquantes } from "@/lib/panier-affichage";

describe("texte de la bulle du panier", () => {
  it("dit « Commander » avec le logo du panier tant que le client n'a rien touché", () => {
    expect(etatBulle({ etape: "prenom", occupe: false, guide: false })).toEqual({
      cle: "bulle.commander",
      logo: "sac",
    });
  });

  it("nomme ce qui manque après le premier toucher", () => {
    expect(etatBulle({ etape: "article", occupe: false, guide: true }).cle).toBe("bulle.article");
    expect(etatBulle({ etape: "ville", occupe: false, guide: true }).cle).toBe("bulle.ville");
    expect(etatBulle({ etape: "prenom", occupe: false, guide: true }).cle).toBe("bulle.prenom");
  });

  it("dit « Envoyer | WhatsApp » quand tout est rempli", () => {
    expect(etatBulle({ etape: null, occupe: false, guide: true })).toEqual({
      cle: "bulle.envoyer",
      logo: "fleche",
    });
  });

  it("dit « On vérifie » pendant l'envoi", () => {
    expect(etatBulle({ etape: null, occupe: true, guide: true }).cle).toBe("bulle.verification");
  });

  it("demande d'abord de remplacer un article épuisé", () => {
    expect(etatBulle({ etape: "remplacer", occupe: true, guide: false }).cle).toBe(
      "bulle.remplacer",
    );
  });

  it("coupe le texte au signe |", () => {
    expect(couperBulle("Commander | 3 pièces")).toEqual({
      gauche: "Commander",
      droite: "3 pièces",
    });
    expect(couperBulle("Commander")).toEqual({ gauche: "Commander", droite: "" });
  });
});

describe("articles manquants pour la livraison", () => {
  it("compte les pièces, pas les lignes", () => {
    expect(piecesManquantes(1, 2)).toBe(1);
    // Deux fois le même article : 2 pièces, le minimum de 2 est atteint.
    expect(piecesManquantes(2, 2)).toBe(0);
    expect(piecesManquantes(1, 3)).toBe(2);
    expect(piecesManquantes(5, 3)).toBe(0);
  });
});
