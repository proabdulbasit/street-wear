import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { envoyerPhoto, envoyerPhotoProduit, retirerPhotos } from "@/lib/photos-envoi";
import { CHEMIN_PHOTO_VALIDE, NOM_PHOTO_VALIDE, cheminFormat, nomFichier, nomsFichiers, typeFichierPhoto } from "@/lib/photos";

const mocks = vi.hoisted(() => ({ upload: vi.fn(), remove: vi.fn(), encoder: vi.fn(), heic: vi.fn() }));
vi.mock("@/lib/backend-panel", () => ({ supabase: { storage: { from: () => ({ upload: mocks.upload, remove: mocks.remove }) } } }));
vi.mock("@/lib/photos-encodage", () => ({ encoderCopie: mocks.encoder, LIMITE_COPIE: 10 * 1024 * 1024 }));
vi.mock("@/lib/photos-heic", () => ({ convertirHeic: mocks.heic }));
let fermer: ReturnType<typeof vi.fn>;
let dessins: number[][];
let tailles: [number, number][];
let toiles: HTMLCanvasElement[];
const fichier = () => new File(["photo"], "photo.jpg", { type: "image/jpeg" });
beforeEach(() => {
  vi.clearAllMocks();
  fermer = vi.fn(); dessins = []; tailles = []; toiles = [];
  vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 8000, height: 6000, close: fermer })));
  const creer = document.createElement.bind(document);
  vi.spyOn(document, "createElement").mockImplementation((nom, options) => {
    const element = creer(nom, options);
    if (nom === "canvas") {
      const canvas = element as HTMLCanvasElement;
      toiles.push(canvas);
      vi.spyOn(canvas, "getContext").mockImplementation(() => ({ drawImage: (_image: unknown, ...args: number[]) => dessins.push(args), getImageData: (_x:number,_y:number,w:number,h:number)=>{const data=new Uint8ClampedArray(w*h*4);for(let y=50;y<Math.min(250,h);y++)for(let x=100;x<Math.min(300,w);x++)data[(y*w+x)*4+3]=1;return {data,width:w,height:h};} }) as unknown as CanvasRenderingContext2D);
    }
    return element;
  });
  mocks.encoder.mockImplementation(async (canvas: HTMLCanvasElement) => {
    tailles.push([canvas.width, canvas.height]);
    return new Blob(["copie"], { type: "image/webp" });
  });
  mocks.upload.mockResolvedValue({ error: null }); mocks.remove.mockResolvedValue({ error: null });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("copies et envoi", () => {
  it("48 Mpx : trois canvas réduits, proportions exactes, libérés avant le réseau", async () => {
    mocks.upload.mockImplementation(async () => { expect(fermer).toHaveBeenCalledOnce(); return { error: null }; });
    const progression = vi.fn();
    await envoyerPhotoProduit(fichier(), { progression });
    expect(tailles).toEqual([[480, 360], [960, 720], [1600, 1200]]);
    expect(dessins).toEqual([[0, 0, 480, 360], [0, 0, 960, 720], [0, 0, 1600, 1200]]);
    expect(toiles.every((c) => c.width === 0 && c.height === 0)).toBe(true);
    expect(progression).toHaveBeenLastCalledWith(100);
  });
  it("rogne seulement les copies de bulle et conserve l’original intact", async()=>{
    const original=new File(["photo"],"photo.png",{type:"image/png"});
    const r=await envoyerPhotoProduit(original,{rogner:true});
    expect(r.largeur).toBe(8000);expect(r.largeurCopie/r.hauteurCopie).toBe(1);
    expect(mocks.upload.mock.calls[0]?.[1]).toBe(original);
    expect(tailles).toEqual([[480,480],[960,960],[1600,1600]]);
    expect(dessins[1]).toHaveLength(8);
  });
  it("n'agrandit jamais une petite photo", async () => {
    vi.mocked(createImageBitmap).mockResolvedValue({ width: 320, height: 240, close: fermer } as ImageBitmap);
    await envoyerPhotoProduit(fichier());
    expect(tailles).toEqual([[320, 240], [320, 240], [320, 240]]);
  });
  it.each(["image/webp", "image/jpeg", "image/png"])("extension, type et chemins concordent en %s", async (type) => {
    mocks.encoder.mockResolvedValue(new Blob(["copie"], { type }));
    const resultat = await envoyerPhotoProduit(fichier());
    expect(CHEMIN_PHOTO_VALIDE.test(resultat.chemin)).toBe(true);
    for (const [nom, blob, options] of mocks.upload.mock.calls.slice(1)) {
      expect(NOM_PHOTO_VALIDE.test(nom)).toBe(true);
      expect(typeFichierPhoto(nom)).toBe(type);
      expect(blob.type).toBe(type);
      expect(options.contentType).toBe(type);
    }
  });
  it("PNG supérieur à 10 Mo : 1600, 1400, 1200 puis 960, sans refus", async () => {
    mocks.encoder.mockImplementation(async (canvas: HTMLCanvasElement) => {
      tailles.push([canvas.width, canvas.height]);
      return new Blob([new Uint8Array(canvas.width > 960 ? 10 * 1024 * 1024 + 1 : 100)], { type: "image/png" });
    });
    await envoyerPhotoProduit(fichier());
    expect(tailles.map(([largeur]) => largeur)).toEqual([480, 960, 1600, 1400, 1200, 960]);
    expect(mocks.upload).toHaveBeenCalledTimes(4);
  });
  it("PNG encore trop lourd à 960 : poursuit la réduction", async () => {
    mocks.encoder.mockImplementation(async (canvas: HTMLCanvasElement) => new Blob([new Uint8Array(canvas.width > 768 ? 10 * 1024 * 1024 + 1 : 100)], { type: "image/png" }));
    await expect(envoyerPhotoProduit(fichier())).resolves.toHaveProperty("chemin");
    expect(mocks.upload).toHaveBeenCalledTimes(4);
  });
  it("copie produit en échec : retire les trois copies et l'original, aucune valeur retournée", async () => {
    mocks.upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: "coupure" } });
    await expect(envoyerPhotoProduit(fichier())).rejects.toThrow("échoué");
    expect(mocks.remove).toHaveBeenCalledTimes(2);
    expect(mocks.remove.mock.calls[0]?.[0]).toHaveLength(3);
    expect(mocks.remove.mock.calls[1]?.[0]).toHaveLength(5);
  });
  it("bulle en échec : retire aussi la copie déjà envoyée", async () => {
    mocks.upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: "coupure" } });
    await expect(envoyerPhoto(fichier())).rejects.toThrow("échoué");
    expect(mocks.remove).toHaveBeenCalledOnce();
    expect(mocks.remove.mock.calls[0]?.[0]).toHaveLength(2);
  });
  it("connexion coupée pendant nettoyage : reprend ce nettoyage AVANT Réessayer", async () => {
    mocks.upload.mockResolvedValueOnce({ error: { message: "coupure" } });
    mocks.remove.mockResolvedValueOnce({ error: { message: "hors ligne" } }).mockResolvedValueOnce({ error: { message: "hors ligne" } });
    await expect(envoyerPhotoProduit(fichier())).rejects.toThrow("nettoyage");
    mocks.upload.mockImplementation(async () => { expect(mocks.remove).toHaveBeenCalledTimes(4); return { error: null }; });
    await expect(envoyerPhotoProduit(fichier())).resolves.toHaveProperty("chemin");
  });
  it("une ancienne photo protégée par la base ne bloque jamais un nouvel envoi", async () => {
    mocks.remove.mockResolvedValueOnce({ error: { message: "photo utilisée" } }).mockResolvedValueOnce({ error: { message: "photo utilisée" } });
    await retirerPhotos(["a".repeat(32) + "n"]);
    await envoyerPhotoProduit(fichier());
    expect(mocks.remove).toHaveBeenCalledTimes(2);
  });
  it("HEIC natif illisible : conversion locale, orientation demandée au lecteur natif", async () => {
    vi.mocked(createImageBitmap).mockRejectedValue(new Error("heic"));
    mocks.heic.mockResolvedValue({ image: { width: 1600, height: 2133, close: fermer }, largeur: 6000, hauteur: 8000 });
    const heic = new File(["heic"], "photo.heic", { type: "image/heic" });
    const resultat = await envoyerPhotoProduit(heic);
    expect(createImageBitmap).toHaveBeenCalledWith(heic, { imageOrientation: "from-image" });
    expect(mocks.heic).toHaveBeenCalledWith(heic);
    expect(resultat.largeur).toBe(6000);
    expect(mocks.upload.mock.calls[0]?.[0]).toMatch(/\.heic$/);
  });
  it("HEIF conserve l'original et son vrai type", async () => {
    await envoyerPhotoProduit(new File(["heif"], "photo.heif", { type: "image/heif" }));
    expect(mocks.upload.mock.calls[0]?.[0]).toMatch(/\.heif$/);
    expect(mocks.upload.mock.calls[0]?.[2]).toMatchObject({ contentType: "image/heif" });
  });
  it("ne change ni les noms ni les adresses des photos WebP existantes", () => {
    const ancien = "a".repeat(32), net = ancien + "n";
    expect(cheminFormat(ancien, "image/webp")).toBe(ancien);
    expect(nomsFichiers(ancien)).toEqual([ancien + "_600.webp", ancien + "_1400.webp"]);
    expect(nomFichier(net, 1600)).toBe(net + "_1600.webp");
    expect(NOM_PHOTO_VALIDE.test(net + "j_1600.png")).toBe(false);
    expect(NOM_PHOTO_VALIDE.test(net + ".jpg")).toBe(false);
  });
});