import { beforeEach, describe, expect, it, vi } from "vitest";
const etat = vi.hoisted(() => ({ refuse: false, appels: [] as string[] }));
vi.mock("@/lib/backend-panel", () => ({
  supabase: {
    from: (table: string) => {
      let action = "lecture";
      const q = {
        select: () => q,
        update: () => {
          action = "modification";
          return q;
        },
        delete: () => {
          action = "suppression";
          return q;
        },
        eq: () => q,
        single: async () => {
          etat.appels.push(`${table}:${action}`);
          return etat.refuse
            ? { data: null, error: { message: "Aucune ligne" } }
            : { data: { id: "b" }, error: null };
        },
        then: (res: (v: unknown) => unknown) => {
          etat.appels.push(`${table}:${action}`);
          return Promise.resolve(res({ data: [], error: null }));
        },
      };
      return q;
    },
  },
}));
vi.mock("@/components/admin/donnees", () => ({ retirerFichiers: vi.fn() }));
import { enregistrerBulle, basculerBulle, basculerPack } from "@/components/admin/donnees-accueil";

beforeEach(() => {
  etat.refuse = false;
  etat.appels = [];
});
describe("enregistrement d'une bulle", () => {
  const bulle = {
    id: "b",
    type: "promo" as const,
    pack_id: "p",
    categorie_id: null,
    titre: "Nouveau titre",
    titre_nl: "",
    titre_en: "",
    sous_titre: "",
    sous_titre_nl: "",
    sous_titre_en: "",
    prix_centimes: null,
    couleur: "bleu",
    type_photo: "sans_fond" as const,
    lien: "",
    actif: true,
    photos: [],
  };
  it("refuse un enregistrement qui n'a modifié aucune ligne et ne retire pas les photos", async () => {
    etat.refuse = true;
    await expect(enregistrerBulle(bulle, 1)).rejects.toThrow(
      "La bulle n'a pas pu être enregistrée.",
    );
    expect(etat.appels).not.toContain("bulle_photos:suppression");
  });
  it("remplace les photos après confirmation de la modification", async () => {
    await expect(enregistrerBulle(bulle, 1)).resolves.toBe("b");
    expect(etat.appels.indexOf("bulles:modification")).toBeLessThan(
      etat.appels.indexOf("bulle_photos:suppression"),
    );
  });
  it("ne confirme pas un changement de visibilité sans ligne modifiée", async () => {
    etat.refuse = true;
    await expect(basculerBulle("b", true)).rejects.toThrow();
    await expect(basculerPack("p", true)).rejects.toThrow();
  });
});
