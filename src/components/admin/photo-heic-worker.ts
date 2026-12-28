// Un travailleur neuf par photo HEIC : sa terminaison libère aussi le tas WebAssembly.
import libheif from "libheif-js/libheif-wasm/libheif-bundle.mjs";

type PhotoHeif = {
  get_width(): number;
  get_height(): number;
  is_primary(): boolean;
  display(pixels: ImageData, retour: (pixels: ImageData | null) => void): void;
  free(): void;
};
type ModuleHeif = { HeifDecoder: new () => { decode(fichier: Uint8Array): PhotoHeif[] } };
const travailleur = self as unknown as {
  onmessage: ((e: MessageEvent<ArrayBuffer>) => void) | null;
  postMessage(message: unknown, transfert?: Transferable[]): void;
};
travailleur.onmessage = async (e) => {
  let images: PhotoHeif[] = [];
  let bitmap: ImageBitmap | undefined;
  try {
    const module = await libheif() as ModuleHeif;
    images = new module.HeifDecoder().decode(new Uint8Array(e.data));
    const image = images.find((p) => p.is_primary()) ?? images[0];
    if (!image) throw new Error("Photo HEIC illisible.");
    const largeur = image.get_width(), hauteur = image.get_height();
    const pixels = new ImageData(largeur, hauteur);
    await new Promise<void>((resolve, reject) => image.display(pixels, (resultat) => {
      if (resultat) resolve(); else reject(new Error("Photo HEIC illisible."));
    }));
    // Aucun canvas en taille réelle, même pour 48 Mpx. Le décodeur applique les transformations HEIF.
    const rapport = Math.min(1, 1600 / largeur);
    bitmap = await createImageBitmap(pixels, {
      resizeWidth: Math.max(1, Math.round(largeur * rapport)),
      resizeHeight: Math.max(1, Math.round(hauteur * rapport)),
      resizeQuality: "high",
    });
    travailleur.postMessage({ bitmap, largeur, hauteur }, [bitmap]);
    bitmap = undefined;
  } catch {
    travailleur.postMessage({ erreur: "Cette photo HEIC est illisible ; enregistre-la en JPG puis réessaie." });
  } finally {
    bitmap?.close();
    for (const image of images) image.free();
  }
};