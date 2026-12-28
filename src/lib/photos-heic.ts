export type PhotoLue = { image: ImageBitmap; largeur: number; hauteur: number };

/** Le fichier reste sur l'appareil. Aucun service de conversion, aucune URL de photo à révoquer. */
export async function convertirHeic(fichier: File): Promise<PhotoLue> {
  const travailleur = new Worker(new URL("../components/admin/photo-heic-worker.ts", import.meta.url), { type: "module" });
  try {
    const contenu = await fichier.arrayBuffer();
    return await new Promise<PhotoLue>((resolve, reject) => {
      travailleur.onmessage = (e: MessageEvent<{ bitmap?: ImageBitmap; largeur: number; hauteur: number; erreur?: string }>) => {
        if (e.data.bitmap) resolve({ image: e.data.bitmap, largeur: e.data.largeur, hauteur: e.data.hauteur });
        else reject(new Error(e.data.erreur ?? "Cette photo HEIC est illisible ; enregistre-la en JPG puis réessaie."));
      };
      travailleur.onerror = () => reject(new Error("Cette photo HEIC est illisible ; enregistre-la en JPG puis réessaie."));
      travailleur.postMessage(contenu, [contenu]);
    });
  } finally { travailleur.terminate(); }
}