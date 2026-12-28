import { describe, expect, it, vi } from "vitest";
import { encoderPhoto, encoderCopie, contientTransparence } from "@/lib/photos-encodage";

function toile(alpha = 255, natif?: (type: string, qualite: number) => Blob | null) {
  const pixels = { width: 1, height: 1, data: new Uint8ClampedArray([80, 100, 120, alpha]) } as ImageData;
  const toBlob = vi.fn((retour: BlobCallback, type: string, qualite: number) =>
    retour(natif ? natif(type, qualite) : new Blob(["pixels"], { type: type === "image/webp" ? "image/png" : type })),
  );
  const canvas = { width: 1, height: 1, toBlob, getContext: () => ({ getImageData: () => pixels }) } as unknown as HTMLCanvasElement;
  return { canvas, toBlob, pixels };
}

describe("encodage local des photos", () => {
  it("accepte WebP natif uniquement si le vrai type est WebP", async () => {
    const { canvas } = toile(255, (type) => new Blob(["natif"], { type }));
    const wasm = vi.fn();
    expect((await encoderPhoto(canvas, 0.85, wasm)).type).toBe("image/webp");
    expect(wasm).not.toHaveBeenCalled();
  });
  it.each([255, 0])("Safari renvoie PNG : WebAssembly produit WebP avec alpha %i", async (alpha) => {
    const { canvas, pixels } = toile(alpha);
    const wasm = vi.fn(async () => new Blob(["webp"], { type: "image/webp" }));
    expect((await encoderPhoto(canvas, 0.85, wasm)).type).toBe("image/webp");
    expect(wasm).toHaveBeenCalledWith(pixels, 0.85);
  });
  it("WebAssembly en échec : photo opaque en JPEG qualité 0,85", async () => {
    const { canvas, toBlob } = toile();
    const blob = await encoderPhoto(canvas, 0.7, async () => { throw new Error("wasm"); });
    expect(blob.type).toBe("image/jpeg");
    expect(toBlob).toHaveBeenLastCalledWith(expect.any(Function), "image/jpeg", 0.85);
  });
  it("WebAssembly en échec : la moindre transparence reste en PNG", async () => {
    const { canvas } = toile(254);
    expect((await encoderPhoto(canvas, 0.85, async () => { throw new Error("wasm"); })).type).toBe("image/png");
  });
  it("rejette un faux WebP de l'encodeur et prend JPEG", async () => {
    const { canvas } = toile();
    expect((await encoderPhoto(canvas, 0.85, async () => new Blob(["png"], { type: "image/png" }))).type).toBe("image/jpeg");
  });
  it.each([[480, 150_000], [960, 400_000], [1600, 900_000]])("objectif strict pour %i px : %i octets", async (taille, objectif) => {
    const qualites: number[] = [];
    const { canvas } = toile(255, (_type, q) => {
      qualites.push(q);
      return new Blob([new Uint8Array(q === 0.85 ? objectif : objectif - 1)], { type: "image/webp" });
    });
    expect((await encoderCopie(canvas, taille)).size).toBe(objectif - 1);
    expect(qualites).toEqual([0.85, 0.8]);
  });
  it("objectif non atteint à 0,70 : accepte sans descendre plus bas", async () => {
    const qualites: number[] = [];
    const { canvas } = toile(255, (_type, q) => { qualites.push(q); return new Blob([new Uint8Array(150_001)], { type: "image/webp" }); });
    expect((await encoderCopie(canvas, 480)).size).toBe(150_001);
    expect(qualites).toEqual([0.85, 0.8, 0.75, 0.7]);
  });
  it("ne perd aucun pixel semi-transparent dans le choix PNG", () => {
    expect(contientTransparence(toile(254).pixels)).toBe(true);
    expect(contientTransparence(toile(255).pixels)).toBe(false);
  });
});