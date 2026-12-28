import { describe, expect, it } from "vitest";

import {
  PAR_PAGE,
  aDesFiltres,
  chercherCatalogue,
  compterAvecFacettes,
  facettesDe,
  filtrerCatalogue,
  filtresApplicables,
  interpoler,
  langueDuCookie,
  motPourNombre,
  pageDe,
  plageDeTailles,
  type CategoriePublique,
  type LigneCatalogue,
} from "@/lib/catalogue";

const chaussures: CategoriePublique = {
  id: "c1",
  code: "ch",
  nomFr: "Chaussures",
  nomNl: "Schoenen",
  nomEn: "",
  motFr: "une paire",
  motNl: "een paar",
  motEn: "",
  plurielFr: "paires",
  plurielNl: "paren",
  plurielEn: "",
  typeTaille: "pointures",
  tailles: ["36", "37", "38", "39", "40", "41", "42", "43", "44", "45"],
  filtreModele: true,
};
const sacs: CategoriePublique = {
  id: "c2",
  code: "sa",
  nomFr: "Sacs",
  nomNl: "Tassen",
  nomEn: "",
  motFr: "un sac",
  motNl: "een tas",
  motEn: "",
  plurielFr: "sacs",
  plurielNl: "tassen",
  plurielEn: "",
  typeTaille: "unique",
  tailles: ["UNIQUE"],
  filtreModele: false,
};
const vetements: CategoriePublique = {
  id: "c3",
  code: "ve",
  nomFr: "Vêtements",
  nomNl: "Kleding",
  nomEn: "",
  motFr: "un vêtement",
  motNl: "een kledingstuk",
  motEn: "",
  plurielFr: "vêtements",
  plurielNl: "kledingstukken",
  plurielEn: "",
  typeTaille: "tailles",
  tailles: ["S", "M", "L", "XL"],
  filtreModele: false,
};
const categories = [chaussures, sacs, vetements];

// 100 produits de test : 60 chaussures, 20 sacs, 20 vêtements.
const MODELES = ["Basse", "Montante", "Running"];
const produits: LigneCatalogue[] = Array.from({ length: 100 }, (_, i) => {
  const base = {
    id: `p${i}`,
    prixCentimes: 5000 + i * 10,
    photo: null,
    photoEntiere: false,
    derniere: i % 10 === 0,
  };
  if (i < 60) {
    return {
      ...base,
      reference: `CH-${String(i + 1).padStart(3, "0")}`,
      nom: `Basket ${i + 1}`,
      categorieId: "c1",
      modele: `Modèle ${i}`,
      marqueId: MODELES[i % 3] ?? null,
      marqueNom: MODELES[i % 3] ?? null,
      tailles: [String(36 + (i % 10)), String(36 + ((i + 1) % 10))],
    };
  }
  if (i < 80) {
    return {
      ...base,
      reference: `SA-${String(i - 59).padStart(3, "0")}`,
      nom: `Sac ${i - 59}`,
      categorieId: "c2",
      modele: null,
      tailles: ["UNIQUE"],
    };
  }
  return {
    ...base,
    reference: `VE-${String(i - 79).padStart(3, "0")}`,
    nom: `Survêtement ${i - 79}`,
    categorieId: "c3",
    modele: null,
    tailles: i % 2 === 0 ? ["S", "M"] : ["L", "XL"],
  };
});

describe("filtres du catalogue", () => {
  it("compte les articles de chaque marque dans la catégorie seulement", () => {
    const facettes = facettesDe(produits, chaussures);
    expect(facettes.marques).toEqual([
      { id: "Basse", nom: "Basse", nombre: 20 },
      { id: "Montante", nom: "Montante", nombre: 20 },
      { id: "Running", nom: "Running", nombre: 20 },
    ]);
    expect(facettesDe(produits, sacs).marques).toEqual([]);
  });

  it("propose et filtre une taille propre au produit, absente de sa catégorie", () => {
    const personnalise = [{ ...produits[80]!, tailles: ["XXL"] }];
    expect(facettesDe(personnalise, vetements).tailles).toEqual(["XXL"]);
    expect(filtrerCatalogue(personnalise, categories, { cat: "ve", t: ["XXL"], m: [] })).toHaveLength(1);
    expect(facettesDe([], vetements).tailles).toEqual([]);
  });
  it("« Tout » montre tous les produits et ignore les filtres", () => {
    expect(
      filtrerCatalogue(produits, categories, { cat: "", t: ["38"], m: ["Basse"] }),
    ).toHaveLength(100);
  });

  it("une catégorie ne montre que ses produits", () => {
    expect(filtrerCatalogue(produits, categories, { cat: "ch", t: [], m: [] })).toHaveLength(60);
    expect(filtrerCatalogue(produits, categories, { cat: "sa", t: [], m: [] })).toHaveLength(20);
    expect(filtrerCatalogue(produits, categories, { cat: "zz", t: [], m: [] })).toHaveLength(0);
  });

  it("plusieurs pointures : un produit suffit d'en avoir une", () => {
    const une = filtrerCatalogue(produits, categories, { cat: "ch", t: ["38"], m: [] });
    expect(une).toHaveLength(12);
    expect(une.every((p) => p.tailles.includes("38"))).toBe(true);
    const deux = filtrerCatalogue(produits, categories, { cat: "ch", t: ["38", "42"], m: [] });
    expect(deux).toHaveLength(24);
  });

  it("pointure et identifiant de marque se combinent", () => {
    const resultat = filtrerCatalogue(produits, categories, { cat: "ch", t: ["38"], m: ["Basse"] });
    expect(resultat.length).toBeGreaterThan(0);
    expect(resultat.every((p) => p.marqueId === "Basse" && p.tailles.includes("38"))).toBe(true);
  });

  it("chaque catégorie peut filtrer ses marques, Tout aucun", () => {
    expect(aDesFiltres(undefined)).toBe(false);
    expect(aDesFiltres(sacs)).toBe(true);
    expect(aDesFiltres(chaussures)).toBe(true);
    expect(aDesFiltres(vetements)).toBe(true);
    expect(filtresApplicables(vetements, ["M", "38", "XXL"], ["Basse"])).toEqual({
      t: ["M", "38", "XXL"],
      m: ["Basse"],
    });
    expect(filtresApplicables(sacs, ["UNIQUE"], ["Basse"])).toEqual({ t: [], m: ["Basse"] });
    expect(facettesDe(produits, vetements)).toMatchObject({
      tailles: ["S", "M", "L", "XL"],
      modeles: [],
    });
  });

  it("ne propose que les tailles et marques en stock", () => {
    const peu = produits.filter((p) => p.categorieId === "c1").slice(0, 2);
    const facettes = facettesDe(peu, chaussures);
    expect(facettes.tailles).toEqual(["36", "37", "38"]);
    expect(facettes.modeles).toEqual(["Basse", "Montante"]);
  });

  it("le nombre du bouton est exactement celui de la liste", () => {
    const facettes = facettesDe(produits, chaussures);
    for (const [t, m] of [
      [["38"], []],
      [["38", "42"], ["Running"]],
      [[], ["Montante"]],
      [["45"], ["Basse", "Montante"]],
    ] as [string[], string[]][]) {
      expect(compterAvecFacettes(facettes, t, m)).toBe(
        filtrerCatalogue(produits, categories, { cat: "ch", t, m }).length,
      );
    }
  });
});

describe("chargement par 12", () => {
  it("découpe 100 produits en pages de 12, sans doublon ni oubli", () => {
    const vus: string[] = [];
    let page: number | null = 0;
    let tours = 0;
    while (page !== null) {
      const resultat = pageDe(produits, categories, page);
      expect(resultat.total).toBe(100);
      expect(resultat.produits.length).toBeLessThanOrEqual(PAR_PAGE);
      vus.push(...resultat.produits.map((p) => p.id));
      page = resultat.suivante;
      tours += 1;
    }
    expect(tours).toBe(9);
    expect(vus).toEqual(produits.map((p) => p.id));
  });

  it("une carte ne contient ni quantité ni modèle", () => {
    const carte = pageDe(produits, categories, 0).produits[0];
    expect(Object.keys(carte ?? {}).sort()).toEqual([
      "derniere",
      "entiere",
      "id",
      "nom",
      "photo",
      "prixCentimes",
      "reference",
      "tailles",
      "unique",
    ]);
  });
});

describe("recherche", () => {
  it("trouve par nom, marque ou référence, sans tenir compte des accents ni des majuscules", () => {
    expect(chercherCatalogue(produits, "survetement 3").map((p) => p.reference)).toContain(
      "VE-003",
    );
    expect(chercherCatalogue(produits, "BASKET")).toHaveLength(60);
    expect(chercherCatalogue(produits, "sa-007").map((p) => p.nom)).toEqual(["Sac 7"]);
    expect(chercherCatalogue(produits, "   ")).toHaveLength(0);
    expect(chercherCatalogue(produits, "introuvable")).toHaveLength(0);
  });
});

describe("textes", () => {
  it("écrit « Voir 12 paires », « Voir 1 paire », et le mot général sans catégorie", () => {
    const general = { un: "article", plusieurs: "articles" };
    const voir = (n: number, c?: CategoriePublique) =>
      interpoler("Voir {n} {mot}", { n, mot: motPourNombre(n, c, "fr", general) });
    expect(voir(12, chaussures)).toBe("Voir 12 paires");
    expect(voir(1, chaussures)).toBe("Voir 1 paire");
    expect(voir(3, sacs)).toBe("Voir 3 sacs");
    expect(voir(5)).toBe("Voir 5 articles");
    expect(motPourNombre(2, chaussures, "nl", general)).toBe("paren");
    expect(motPourNombre(1, chaussures, "nl", general)).toBe("paar");
  });

  it("lit la langue retenue sur l'appareil", () => {
    expect(langueDuCookie("a=1; langue=nl; b=2")).toBe("nl");
    expect(langueDuCookie("langue=fr")).toBe("fr");
    expect(langueDuCookie("x=1; langue=en")).toBe("en");
    expect(langueDuCookie("langue=de")).toBeNull();
    expect(langueDuCookie("")).toBeNull();
  });
});

describe("tailles affichées sur une carte", () => {
  it("plus de 5 tailles en stock : « 36 à 45 »", () => {
    expect(plageDeTailles(["36", "37", "38", "39", "41", "45"])).toEqual({ de: "36", a: "45" });
  });

  it("5 tailles ou moins : une par une", () => {
    expect(plageDeTailles(["S", "M", "XL"])).toBeNull();
    expect(plageDeTailles(["36", "37", "38", "39", "40"])).toBeNull();
    expect(plageDeTailles([])).toBeNull();
  });
});
