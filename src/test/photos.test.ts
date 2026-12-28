import { describe, expect, it } from "vitest";

import {
  NOM_PHOTO_VALIDE,
  adressePhoto,
  dimensionsCible,
  dimensionsLargeur,
  nomAleatoire,
  nomFichier,
  nomsFichiers,
  risqueFloue,
  sourcesPhoto,
} from "@/lib/photos";

describe("photos", () => {
  it("réduit le plus grand côté à la taille demandée", () => {
    expect(dimensionsCible(4000, 3000, 1400)).toEqual({ largeur: 1400, hauteur: 1050 });
    expect(dimensionsCible(3000, 4000, 600)).toEqual({ largeur: 450, hauteur: 600 });
  });

  it("n'agrandit jamais une petite photo", () => {
    expect(dimensionsCible(500, 300, 600)).toEqual({ largeur: 500, hauteur: 300 });
  });

  it("donne un nom aléatoire différent à chaque photo", () => {
    const a = nomAleatoire();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(nomAleatoire()).not.toBe(a);
    expect(nomFichier(a, 600)).toBe(`${a}_600.webp`);
  });

  it("sert les photos par une adresse du site, jamais par celle du backend", () => {
    const a = nomAleatoire();
    expect(adressePhoto(a, 1400)).toBe(`/images/p/${a}_1400.webp`);
    expect(NOM_PHOTO_VALIDE.test(nomFichier(a, 600))).toBe(true);
    expect(NOM_PHOTO_VALIDE.test("../secret.webp")).toBe(false);
    expect(NOM_PHOTO_VALIDE.test("logo.webp")).toBe(false);
  });

  it("crée les copies nettes par largeur, sans agrandir une petite photo", () => {
    expect(dimensionsLargeur(4000, 3000, 1600)).toEqual({ largeur: 1600, hauteur: 1200 });
    expect(dimensionsLargeur(3000, 4000, 480)).toEqual({ largeur: 480, hauteur: 640 });
    expect(dimensionsLargeur(800, 600, 1600)).toEqual({ largeur: 800, hauteur: 600 });
  });

  it("avertit sous 1000 px de large", () => {
    expect(risqueFloue(999)).toBe(true);
    expect(risqueFloue(1000)).toBe(false);
  });

  it("sert les photos nettes en 480, 960 et 1600 px", () => {
    const nette = `${nomAleatoire()}n`;
    expect(nomsFichiers(nette)).toEqual([
      `${nette}_480.webp`,
      `${nette}_960.webp`,
      `${nette}_1600.webp`,
    ]);
    expect(sourcesPhoto(nette, "50vw")).toEqual({
      sizes: "50vw",
      srcSet: `/images/p/${nette}_480.webp 480w, /images/p/${nette}_960.webp 960w, /images/p/${nette}_1600.webp 1600w`,
      src: `/images/p/${nette}_960.webp`,
    });
    for (const nom of nomsFichiers(nette)) expect(NOM_PHOTO_VALIDE.test(nom)).toBe(true);
    expect(NOM_PHOTO_VALIDE.test(`${nette}_600.webp`)).toBe(false);
    expect(NOM_PHOTO_VALIDE.test(`${nette}.jpg`)).toBe(false);
  });

  it("les photos déjà en ligne gardent leurs deux tailles", () => {
    const ancienne = nomAleatoire();
    expect(nomsFichiers(ancienne)).toEqual([`${ancienne}_600.webp`, `${ancienne}_1400.webp`]);
    expect(sourcesPhoto(ancienne, "72px").srcSet).toBe(
      `/images/p/${ancienne}_600.webp 600w, /images/p/${ancienne}_1400.webp 1400w`,
    );
    expect(adressePhoto(ancienne, 600)).toBe(`/images/p/${ancienne}_600.webp`);
  });
});
