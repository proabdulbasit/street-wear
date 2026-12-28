import { describe, expect, it } from "vitest";

import {
  composerAccueil,
  decouperTitre,
  lireLien,
  placerArticles,
  remiseExemple,
  type LigneBulle,
  type LignePack,
} from "@/lib/accueil";

const MAINTENANT = Date.parse("2026-12-24T12:00:00Z");
const categories = [
  { id: "c-ch", code: "ch" },
  { id: "c-sa", code: "sa" },
  { id: "c-ve", code: "ve" },
];
const pack: LignePack = {
  id: "pack-folie", prix_centimes: 12000, actif: true, debut: null, fin: null, afficher_bulle: true,
  lignes: [{ categorie_id: "c-sa", ordre: 2 }, { categorie_id: "c-ch", ordre: 1 }, { categorie_id: "c-ve", ordre: 3 }],
};
function bulle(champs: Partial<LigneBulle>): LigneBulle {
  return {
    id: "b", type: "promo", pack_id: null, categorie_id: null, titre: "Titre", titre_nl: "", titre_en: "", sous_titre: null,
    sous_titre_nl: "", sous_titre_en: "", prix_centimes: null, couleur: "noir", type_photo: "sans_fond", lien: null, actif: true,
    ordre: 1, photos: [], ...champs,
  };
}
const promoPack = bulle({ id: "promo", pack_id: "pack-folie", titre: "PACK FOLIE", prix_centimes: 9999, couleur: "jaune_fluo" });
const quatreCategories = ["c-ch", "c-sa", "c-ve", "c-ch"].map((categorie_id, rang) =>
  bulle({ id: `cat${rang}`, type: "categorie", categorie_id, ordre: rang + 1 }),
);

describe("bulles de l'accueil", () => {
  it("un pack de plusieurs catégories ouvre Tout et affiche le prix du pack", () => {
    const { promos } = composerAccueil([promoPack], [pack], categories, MAINTENANT);
    expect(promos[0]?.lien).toEqual({ pack: "pack-folie" });
    expect(promos[0]?.prixCentimes).toBe(12000);
  });

  it("une seule catégorie ouvre cette catégorie, même si elle a plusieurs lignes",()=>{
    const simple={...pack,lignes:[{categorie_id:"c-ch",ordre:0},{categorie_id:"c-ch",ordre:1}]};
    expect(composerAccueil([promoPack],[simple],categories,MAINTENANT).promos[0]?.lien).toEqual({cat:"ch",pack:"pack-folie"});
  });
  it("un lien choisi dans le panel reste prioritaire",()=>{
    expect(composerAccueil([{...promoPack,lien:"cat:sa"}],[pack],categories,MAINTENANT).promos[0]?.lien).toEqual({cat:"sa"});
  });
  it("couper un pack cache aussi sa bulle", () => {
    expect(composerAccueil([promoPack], [{ ...pack, actif: false }], categories, MAINTENANT).promos).toEqual([]);
    expect(composerAccueil([promoPack], [{ ...pack, afficher_bulle: false }], categories, MAINTENANT).promos).toEqual([]);
  });

  it("un pack hors de ses dates cache sa bulle", () => {
    const fini = { ...pack, fin: "2026-12-24T11:00:00Z" };
    const pasCommence = { ...pack, debut: "2026-12-25T00:00:00Z" };
    expect(composerAccueil([promoPack], [fini], categories, MAINTENANT).promos).toEqual([]);
    expect(composerAccueil([promoPack], [pasCommence], categories, MAINTENANT).promos).toEqual([]);
  });

  it("une bulle coupée ne sort pas ; aucune promo active : liste vide", () => {
    expect(composerAccueil([{ ...promoPack, actif: false }], [pack], categories, MAINTENANT).promos).toEqual([]);
  });

  it("trois bulles de catégories au plus, dans l'ordre du panel", () => {
    const { categories: cats } = composerAccueil([...quatreCategories].reverse(), [], categories, MAINTENANT);
    expect(cats.map((c) => c.id)).toEqual(["cat0", "cat1", "cat2"]);
    expect(cats.map((c) => c.lien)).toEqual([{ cat: "ch" }, { cat: "sa" }, { cat: "ve" }]);
  });

  it("une bulle dont la catégorie n'est plus active disparaît", () => {
    const { categories: cats } = composerAccueil(quatreCategories, [], [{ id: "c-sa", code: "sa" }], MAINTENANT);
    expect(cats.map((c) => c.id)).toEqual(["cat1"]);
  });

  it("autre promo : lien choisi dans le panel, produit ou catégorie du site", () => {
    expect(lireLien("cat:sa", ["ch", "sa"])).toEqual({ cat: "sa" });
    expect(lireLien("p:CH-012", ["ch"])).toEqual({ p: "CH-012" });
    expect(lireLien("cat:xx", ["ch"])).toEqual({});
    expect(lireLien("https://ailleurs.example", ["ch"])).toEqual({});
    expect(lireLien(null, ["ch"])).toEqual({});
  });

  it("avec décor : une seule photo, cadrée sur le point touché", () => {
    const photo = { place: "devant", centre_x: 51, centre_y: 61, zoom: 1.2, largeur: 433, hauteur: 548, ordre: 1 };
    const decor = bulle({
      type_photo: "decor",
      photos: [{ ...photo, chemin: "a".repeat(32) }, { ...photo, chemin: "b".repeat(32), ordre: 2 }],
    });
    const { promos } = composerAccueil([decor], [], categories, MAINTENANT);
    expect(promos[0]?.photos).toHaveLength(1);
    expect(promos[0]?.photos[0]).toMatchObject({ x: 0.51, y: 0.61, zoom: 1.2 });
    expect(promos[0]?.photos[0]?.ratio).toBeCloseTo(433 / 548);
  });
});

describe("articles sans fond", () => {
  const photo = (place: "gauche" | "droite" | "devant") => ({ chemin: place, place, x: 0.5, y: 0.5, zoom: 1, ratio: 1 });

  it("promo : positions validées sur la maquette", () => {
    const places = placerArticles([photo("devant"), photo("gauche"), photo("droite")], true);
    expect(places.map((p) => [p.chemin, p.x, p.y, p.l, p.r, p.d])).toEqual([
      ["gauche", 31, 35, 58, -7, 5],
      ["droite", 69, 37, 45, 7, 7.1],
      ["devant", 50, 41, 70, -8, 6.2],
    ]);
    expect(places.every((p) => !p.loin)).toBe(true);
  });

  it("catégorie : les articles de côté restent en retrait derrière celui de devant", () => {
    const places = placerArticles([photo("gauche"), photo("devant")], false);
    expect(places.map((p) => [p.chemin, p.loin])).toEqual([["gauche", true], ["devant", false]]);
    expect(placerArticles([photo("gauche")], false)[0]?.loin).toBe(false);
  });
});

describe("titre d'une bulle", () => {
  it("le dernier mot est en couleur vive quand le titre a plusieurs mots", () => {
    expect(decouperTitre("PACK FOLIE").map((m) => m.vif)).toEqual([false, true]);
    expect(decouperTitre("Chaussures").map((m) => m.vif)).toEqual([false]);
  });

  it("les lettres sont numérotées à la suite, d'un mot à l'autre", () => {
    const mots = decouperTitre("AB CD");
    expect(mots.flatMap((m) => m.lettres.map((l) => l.i))).toEqual([0, 1, 2, 3]);
  });
});

describe("remise d'exemple d'un pack", () => {
  const produits = [
    { id: "p1", categorieId: "c-ch", prixCentimes: 5500 },
    { id: "p2", categorieId: "c-ch", prixCentimes: 6500 },
    { id: "s1", categorieId: "c-sa", prixCentimes: 4500 },
    { id: "v1", categorieId: "c-ve", prixCentimes: 6000 },
  ];
  const lignes = ["c-ch", "c-sa", "c-ve"].map((categorieId) => ({ categorieId, quantite: 1, produits: [] }));

  it("paire + sac + survêtement à 120 € : de 40 € à 50 € de remise", () => {
    expect(remiseExemple(lignes, produits, 12000)).toEqual({ mini: 4000, maxi: 5000 });
  });

  it("avec des produits cochés, seuls ceux-là comptent", () => {
    const coches = [{ categorieId: "c-ch", quantite: 2, produits: ["p2"] }];
    expect(remiseExemple(coches, produits, 10000)).toEqual({ mini: 3000, maxi: 3000 });
  });

  it("pas d'exemple si une ligne n'a aucun produit en vente", () => {
    expect(remiseExemple([{ categorieId: "vide", quantite: 1, produits: [] }], produits, 1000)).toBeNull();
  });
});
