import { render, cleanup } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";

import { PhotoProduit } from "@/components/PhotoProduit";
import { dimensionsLargeur } from "@/lib/photos";

afterEach(cleanup);
describe("affichage commun des photos produit", () => {
  it("le catalogue utilise cover par défaut, bord à bord", () => {
    const { container } = render(
      <PhotoProduit photo={"a".repeat(32) + "n"} sizes="160px" className="ct-photo" />,
    );
    const image = container.querySelector("img");
    expect(image).not.toBeNull();
    expect(image?.style.objectFit).toBe("cover");
    expect(image?.style.objectPosition).toBe("center");
    expect(image?.style.position).toBe("absolute");
    expect(image?.style.width).toBe("100%");
    expect(image?.style.height).toBe("100%");
    expect(image?.style.transform).toBe("");
  });
  it("le bloc Il te manque 1 article utilise contain, sans changer les autres écrans", () => {
    const { container } = render(
      <PhotoProduit
        photo={"a".repeat(32) + "n"}
        sizes="160px"
        className="manque-photo"
        ajustement="entier"
      />,
    );
    expect(container.querySelector("img")?.style.objectFit).toBe("contain");
    expect(readFileSync("src/components/site/PanierVues.tsx", "utf8")).toMatch(
      /className="manque-photo" ajustement="entier"/,
    );
    expect(readFileSync("src/components/site/CarteProduit.tsx", "utf8")).not.toContain(
      'ajustement="entier"',
    );
  });
  it("conserve les proportions des copies carrées, verticales et horizontales", () => {
    for (const [l, h] of [
      [2400, 2400],
      [1200, 2400],
      [2400, 1200],
    ] as const) {
      for (const maximum of [480, 960, 1600]) {
        const d = dimensionsLargeur(l, h, maximum);
        expect(d.largeur / d.hauteur).toBeCloseTo(l / h, 3);
      }
    }
  });
  it("refuse toute photo affichée sans le composant commun, hors logos, bulles et pack rond", () => {
    const exceptions: Record<string, string[]> = {
      "src/components/admin/Reglages.tsx": ["ImageReglage"],
      "src/components/site/FermetureSite.tsx": ["FermetureSite"],
      "src/components/PhotoProduit.tsx": ["PhotoProduit"],
      "src/components/site/Entete.tsx": ["Entete"],
      "src/components/site/Bulle.tsx": ["Bulle"],
      "src/components/site/PanierVues.tsx": ["BarreDuPack"],
      "src/components/site/BarresPromo.tsx": ["BarresPromo"],
      "src/components/admin/Panel.tsx": ["Interieur"],
      "src/components/admin/Connexion.tsx": ["Connexion"],
      "src/components/admin/FicheBulle.tsx": ["FicheBulle"],
      "src/components/admin/EditeurAccueil.tsx": ["EditeurAccueil"],
      "src/routes/catalogue.tsx": ["Fermeture"],
    };
    function fichiers(dossier: string): string[] {
      return readdirSync(dossier, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? fichiers(join(dossier, e.name))
          : e.name.endsWith(".tsx")
            ? [join(dossier, e.name)]
            : [],
      );
    }
    const horsComposant: string[] = [];
    for (const chemin of [...fichiers("src/components"), ...fichiers("src/routes")]) {
      const source = ts.createSourceFile(
        chemin,
        readFileSync(chemin, "utf8"),
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
      );
      const visiter = (n: ts.Node) => {
        if (
          (ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) &&
          n.tagName.getText(source) === "img"
        ) {
          let parent: ts.Node | undefined = n.parent;
          let fonction = "";
          while (parent) {
            if (ts.isFunctionDeclaration(parent)) {
              fonction = parent.name?.text ?? "";
              break;
            }
            parent = parent.parent;
          }
          if (!(exceptions[chemin] ?? []).includes(fonction))
            horsComposant.push(`${chemin}:${source.getLineAndCharacterOfPosition(n.pos).line + 1}`);
        }
        ts.forEachChild(n, visiter);
      };
      visiter(source);
    }
    expect(horsComposant).toEqual([]);
  });
});
