import { describe, expect, it } from "vitest";

import { messageCommande } from "@/lib/commande";
import { remiseExemple } from "@/lib/accueil";
import { dateBruxellesIso, dateBruxellesLocale } from "@/lib/date-bruxelles";
import { calculePromos } from "@/lib/promos";
import { calculerPanier, type PackActif } from "@/lib/panier";
import { ecrirePanier, lirePanier } from "@/lib/panier-format";
import { actionsReglages, type DonneesReglages } from "@/lib/reglages";
import { reglageEssai } from "./reglages-fixture";

describe("bug 1 — ligne de pack limitée devenue vide", () => {
  it("ne compte plus un autre produit de la catégorie et ne donne aucune remise", () => {
    const pack: PackActif = {
      id: "pack-limite",
      nom: "Pack limité",
      accroche: "",
      prixCentimes: 1000,
      afficher: true,
      economie: null,
      lignes: [{ categorieId: "ch", quantite: 1, produits: [], restreint: true, enStock: false }],
    };
    const articles = [{ id: "p1", categorieId: "ch", prixCentimes: 6000, stocks: { "41": 1 } }];
    const demandes = [{ id: "p1", taille: "41", quantite: 1 }];
    expect(calculerPanier(demandes, articles, [pack]).remisePackCentimes).toBe(0);

    const resultat = calculePromos(
      [{ id: "p1", categorieId: "ch", prix: 6000, photo: "" }],
      [{ id: pack.id, nom: pack.nom, prix: pack.prixCentimes, lignes: pack.lignes }],
      [],
    );
    expect(resultat.remise).toBe(0);
    expect(resultat.promos[0]?.visible).toBe(false);
    expect(remiseExemple(pack.lignes, [{ id: "p1", categorieId: "ch", prixCentimes: 6000 }], pack.prixCentimes)).toBeNull();
  });
});

describe("bug 2 — nom complet du produit", () => {
  it("conserve le nom long dans le panier et dans le message WhatsApp", () => {
    const nom = `Salomon ${"X".repeat(152)}`;
    const ligne = { id: "00000000-0000-4000-8000-000000000101", reference: "CH-001", taille: "41", quantite: 1, nom, prixCentimes: 5000, photo: null };
    expect(lirePanier(ecrirePanier([ligne]))[0]?.nom).toBe(nom);
    const message = messageCommande({
      langue: "fr",
      numero: "1",
      prenom: "Test",
      mode: "retrait",
      ville: "Anvers",
      lignes: [{ quantite: 1, nom, taille: "41", prixCentimes: 5000, reference: "CH-001" }],
      packs: [],
      code: null,
      totalCentimes: 5000,
      precision: "",
      fin: "",
    });
    expect(message).toContain(nom);
  });
});

describe("bug 4 — date de fin d’un code promo", () => {
  it("utilise Bruxelles en hiver et en été, sans modifier une date inchangée", () => {
    const hiver = "2026-01-15T09:00:00.000Z";
    const ete = "2026-07-15T08:00:00.000Z";
    expect(dateBruxellesLocale(hiver)).toBe("2026-01-15T10:00");
    expect(dateBruxellesIso("2026-01-15T10:00")).toBe(hiver);
    expect(dateBruxellesLocale(ete)).toBe("2026-07-15T10:00");
    expect(dateBruxellesIso("2026-07-15T10:00")).toBe(ete);

    const initial = reglageEssai();
    initial.codes_promo = [{ id: "code-test", code: "TEST", type: "euros", valeur: 1, cumul_pack: true, actif: true, fin: ete, max_utilisations: null, utilisations: 0 }];
    const nouveau = JSON.parse(JSON.stringify(initial)) as DonneesReglages;
    nouveau.codes_promo[0]!["fin"] = dateBruxellesIso(dateBruxellesLocale(ete));
    expect(actionsReglages(initial, nouveau)).toEqual([]);
  });
});
