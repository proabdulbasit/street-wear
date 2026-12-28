// Chargé seulement par l'envoi du panel. Les encodeurs lourds arrivent à la demande.
type EncodeurWasm = (pixels: ImageData, qualite: number) => Promise<Blob>;
export const LIMITE_COPIE = 10 * 1024 * 1024;
export const QUALITES_PHOTO = [0.85, 0.8, 0.75, 0.7] as const;
export const OBJECTIFS_COPIE: Readonly<Record<number, number>> = { 480: 150_000, 960: 400_000, 1600: 900_000 };
let encodeur: Promise<EncodeurWasm> | undefined;

async function webpWasm(pixels: ImageData, qualite: number): Promise<Blob> {
  encodeur ??= (async () => {
    if (typeof window === "undefined") throw new Error("L’encodeur se charge uniquement sur l’appareil.");
    const module = await import("@jsquash/webp/encode.js");
    await module.init({ locateFile: (nom: string) => nom.includes("simd") ? "/wasm/webp_enc_simd.wasm" : "/wasm/webp_enc.wasm" });
    return async (donnees: ImageData, q: number) =>
      new Blob([await module.default(donnees, { quality: q * 100 })], { type: "image/webp" });
  })();
  try {
    return await (await encodeur)(pixels, qualite);
  } catch (e) {
    encodeur = undefined;
    throw e;
  }
}

export function contientTransparence(pixels: ImageData): boolean {
  for (let i = 3; i < pixels.data.length; i += 4) if ((pixels.data[i] ?? 255) < 255) return true;
  return false;
}

export function blobCanvas(canvas: HTMLCanvasElement, type: string, qualite: number): Promise<Blob | null> {
  return new Promise((resolve, reject) => {
    try { canvas.toBlob(resolve, type, qualite); } catch (e) { reject(e); }
  });
}

/** Aucun nom de navigateur : seul le résultat de chaque encodeur compte. */
export async function encoderPhoto(
  canvas: HTMLCanvasElement,
  qualite: number,
  wasm: EncodeurWasm = webpWasm,
  formatSecours?: "image/jpeg" | "image/png",
): Promise<Blob> {
  if (!formatSecours) {
    try {
      const natif = await blobCanvas(canvas, "image/webp", qualite);
      if (natif?.type === "image/webp" && natif.size > 0) return natif;
    } catch { /* Le prochain encodeur prend le relais. */ }
  }
  const contexte = canvas.getContext("2d", { willReadFrequently: true });
  if (!contexte) throw new Error("Impossible de préparer cette photo sur cet appareil.");
  const pixels = contexte.getImageData(0, 0, canvas.width, canvas.height);
  if (!formatSecours) {
    try {
      const blob = await wasm(pixels, qualite);
      if (blob.type === "image/webp" && blob.size > 0) return blob;
    } catch { /* JPEG/PNG ne dépendent pas de WebAssembly. */ }
  }
  const type = formatSecours ?? (contientTransparence(pixels) ? "image/png" : "image/jpeg");
  const secours = await blobCanvas(canvas, type, 0.85);
  if (secours?.type === type && secours.size > 0) return secours;
  throw new Error("Impossible de préparer cette photo. Réessaie avec le fichier d’origine.");
}

/** Seule la qualité WebP baisse ; à 0,70, un objectif manqué ne bloque jamais la photo. */
export async function encoderCopie(
  canvas: HTMLCanvasElement,
  taille: number,
  wasm?: EncodeurWasm,
  formatSecours?: "image/jpeg" | "image/png",
): Promise<Blob> {
  let resultat: Blob | undefined;
  for (const qualite of QUALITES_PHOTO) {
    resultat = await encoderPhoto(canvas, qualite, wasm, formatSecours);
    const objectif = OBJECTIFS_COPIE[taille];
    if (resultat.type !== "image/webp" || !objectif || resultat.size < objectif) return resultat;
  }
  return resultat!;
}