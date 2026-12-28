// Réservé au panel /admin : les pages client n'importent que « photos ».
import { supabase } from "@/lib/backend-panel";
import { encoderCopie, LIMITE_COPIE } from "@/lib/photos-encodage";
import { convertirHeic, type PhotoLue } from "@/lib/photos-heic";
import {
  ESPACE_ORIGINAUX, ESPACE_PHOTOS, EXTENSIONS_ORIGINAL, LARGEURS_NETTES, TAILLES_PHOTO,
  dimensionsCible, dimensionsLargeur, estNette, nomAleatoire, nomFichier, nomsFichiers, cheminFormat,
} from "@/lib/photos";

const TYPES_DIRECTS = ["image/jpeg", "image/png", "image/webp"];
const TYPES_HEIC = ["image/heic", "image/heif"];
const POIDS_MAX = 25 * 1024 * 1024;
const nettoyagesEnAttente = new Set<string>();
export class ErreurPhoto extends Error {}
export type OptionsPhoto = { rogner?: boolean; progression?: (pourcentage: number) => void };
type Variante = { taille: number; blob: Blob; largeur: number; hauteur: number };

function estHeic(fichier: File): boolean {
  return TYPES_HEIC.includes(fichier.type.toLowerCase()) || /\.(heic|heif)$/i.test(fichier.name);
}

/** Le décodeur natif applique l'orientation ; HEIC illisible passe au décodeur local. */
async function lirePhoto(fichier: File): Promise<PhotoLue> {
  const heic = estHeic(fichier);
  const type = fichier.type.toLowerCase();
  if (!heic && !TYPES_DIRECTS.includes(type) && !/\.(jpe?g|png|webp)$/i.test(fichier.name)) {
    throw new ErreurPhoto("Format non accepté. Choisis une photo JPG, PNG, WebP, HEIC ou HEIF.");
  }
  if (fichier.size > POIDS_MAX) throw new ErreurPhoto("Cette photo est trop lourde (25 Mo maximum).");
  try {
    const image = await createImageBitmap(fichier, { imageOrientation: "from-image" });
    return { image, largeur: image.width, hauteur: image.height };
  } catch {
    if (heic) return convertirHeic(fichier);
    throw new ErreurPhoto("Cette photo est illisible. Essaie avec un autre fichier.");
  }
}

function cadreTransparent(image:ImageBitmap) {
  const rapport=Math.min(1,400/Math.max(image.width,image.height));const c=document.createElement("canvas");c.width=Math.max(1,Math.round(image.width*rapport));c.height=Math.max(1,Math.round(image.height*rapport));
  try {const g=c.getContext("2d",{willReadFrequently:true});if(!g)return null;g.drawImage(image,0,0,c.width,c.height);const data=g.getImageData(0,0,c.width,c.height).data;let x=c.width,y=c.height,d=-1,b=-1;
    for(let j=0;j<c.height;j++)for(let i=0;i<c.width;i++)if((data[(j*c.width+i)*4+3]??0)>0){x=Math.min(x,i);y=Math.min(y,j);d=Math.max(d,i);b=Math.max(b,j);}
    if(d<0||x===0&&y===0&&d===c.width-1&&b===c.height-1)return null;
    const gauche=Math.max(0,Math.floor((x-1)/rapport)),haut=Math.max(0,Math.floor((y-1)/rapport));return {x:gauche,y:haut,largeur:Math.min(image.width,Math.ceil((d+2)/rapport))-gauche,hauteur:Math.min(image.height,Math.ceil((b+2)/rapport))-haut};
  } finally {c.width=0;c.height=0;}
}
type Copies = { tailles: readonly number[]; parLargeur: boolean };
/** Une seule copie à la fois, canvas directement réduit, aucun recadrage ni agrandissement. */
async function creerCopies(image: ImageBitmap, copies: Copies, options: OptionsPhoto): Promise<Variante[]> {
  const cadre=options.rogner?cadreTransparent(image):null;
  const dessiner = async (format?: "image/jpeg" | "image/png") => {
    const variantes: Variante[] = [];
    for (const [index, taille] of copies.tailles.entries()) {
      const { largeur, hauteur } = (copies.parLargeur ? dimensionsLargeur : dimensionsCible)(cadre?.largeur??image.width, cadre?.hauteur??image.height, taille);
      const canvas = document.createElement("canvas");
      canvas.width = largeur; canvas.height = hauteur;
      try {
        const contexte = canvas.getContext("2d");
        if (!contexte) throw new ErreurPhoto("Impossible de préparer cette photo sur cet appareil.");
        contexte.imageSmoothingQuality = "high";
        if(cadre)contexte.drawImage(image,cadre.x,cadre.y,cadre.largeur,cadre.hauteur,0,0,largeur,hauteur);else contexte.drawImage(image, 0, 0, largeur, hauteur);
        let blob = await encoderCopie(canvas, taille, undefined, format);
        if (blob.type === "image/png" && blob.size > LIMITE_COPIE) {
          const reduire = async (cible: number) => {
            const dimensions = dimensionsLargeur(cadre?.largeur??image.width, cadre?.hauteur??image.height, cible);
            canvas.width = dimensions.largeur; canvas.height = dimensions.hauteur;
            contexte.imageSmoothingQuality = "high";
            if(cadre)contexte.drawImage(image,cadre.x,cadre.y,cadre.largeur,cadre.hauteur,0,0,canvas.width,canvas.height);else contexte.drawImage(image, 0, 0, canvas.width, canvas.height);
            blob = await encoderCopie(canvas, taille, undefined, "image/png");
          };
          for (const cible of [1400, 1200, 960]) {
            if (blob.size <= LIMITE_COPIE) break;
            if (cible < canvas.width) await reduire(cible);
          }
          // Cas exceptionnel très vertical : continuer sous 960 plutôt que refuser l'envoi.
          while (blob.size > LIMITE_COPIE && canvas.width > 1) await reduire(Math.max(1, Math.floor(canvas.width * 0.8)));
        }
        variantes.push({ taille, blob,largeur:canvas.width,hauteur:canvas.height });
        options.progression?.(10 + Math.round(((index + 1) / copies.tailles.length) * 30));
      } finally { canvas.width = 0; canvas.height = 0; }
    }
    return variantes;
  };
  const variantes = await dessiner();
  const types = new Set(variantes.map((v) => v.blob.type));
  // Une photo conserve un seul format pour toutes ses adresses, même si un encodeur échoue plus tard.
  if (types.size > 1) return dessiner(types.has("image/png") ? "image/png" : "image/jpeg");
  return variantes;
}

export async function preparerPhoto(fichier: File, options: OptionsPhoto = {}) {
  const { image } = await lirePhoto(fichier);
  try {
    return await creerCopies(image, { tailles: TAILLES_PHOTO, parLargeur: false }, options);
  } finally { image.close(); }
}

async function reprendreNettoyage() {
  if (nettoyagesEnAttente.size > 0) await nettoyerEnvoiIncomplet([...nettoyagesEnAttente]);
}

async function envoyerCopies(chemin: string, variantes: Variante[], options: OptionsPhoto) {
  for (const [index, { taille, blob }] of variantes.entries()) {
    const { error } = await supabase.storage.from(ESPACE_PHOTOS).upload(nomFichier(chemin, taille), blob, {
      contentType: blob.type, cacheControl: "31536000", upsert: false,
    });
    if (error) throw new ErreurPhoto("L'envoi de la photo a échoué. Réessaie.");
    options.progression?.(55 + Math.round(((index + 1) / variantes.length) * 45));
  }
}

function extensionOriginal(fichier: File): { extension: string; type: string } {
  const type = fichier.type.toLowerCase();
  if (type === "image/heif" || /\.heif$/i.test(fichier.name)) return { extension: "heif", type: "image/heif" };
  if (estHeic(fichier)) return { extension: "heic", type: "image/heic" };
  if (type === "image/png" || /\.png$/i.test(fichier.name)) return { extension: "png", type: "image/png" };
  if (type === "image/webp" || /\.webp$/i.test(fichier.name)) return { extension: "webp", type: "image/webp" };
  return { extension: "jpg", type: "image/jpeg" };
}

/** Original privé, copies 480/960/1600 ; le bitmap est libéré AVANT tout envoi réseau. */
export async function envoyerPhotoProduit(fichier: File, options: OptionsPhoto = {}): Promise<{ chemin: string; largeur: number; largeurCopie:number; hauteurCopie:number }> {
  await reprendreNettoyage();
  options.progression?.(0);
  const { image, largeur } = await lirePhoto(fichier);
  let variantes: Variante[];
  try {
    variantes = await creerCopies(image, { tailles: LARGEURS_NETTES, parLargeur: true }, options);
  } finally { image.close(); }
  const chemin = cheminFormat(`${nomAleatoire()}n`, variantes[0]?.blob.type ?? "");
  try {
    const { extension, type } = extensionOriginal(fichier);
    const original = await supabase.storage.from(ESPACE_ORIGINAUX).upload(`${chemin}.${extension}`, fichier, { contentType: type, upsert: false });
    if (original.error) throw new ErreurPhoto("L'envoi de la photo a échoué. Réessaie.");
    options.progression?.(55);
    await envoyerCopies(chemin, variantes, options);
    return { chemin, largeur,largeurCopie:variantes[0]?.largeur??largeur,hauteurCopie:variantes[0]?.hauteur??1 };
  } catch (erreur) {
    await nettoyerEnvoiIncomplet([chemin]);
    throw erreur;
  }
}

/** Les règles du stockage interdisent de supprimer une photo encore utilisée. */
async function retirerFichiersBruts(chemins: string[]): Promise<boolean> {
  if (chemins.length === 0) return true;
  const copies = await supabase.storage.from(ESPACE_PHOTOS).remove(chemins.flatMap(nomsFichiers));
  const originaux = chemins.filter(estNette).flatMap((chemin) => EXTENSIONS_ORIGINAL.map((extension) => `${chemin}.${extension}`));
  const resultat = originaux.length > 0 ? await supabase.storage.from(ESPACE_ORIGINAUX).remove(originaux) : null;
  return !copies.error && !resultat?.error;
}

// Un refus légitime de suppression d'une ancienne photo utilisée ne bloque jamais les futurs envois.
export async function retirerPhotos(chemins: string[]): Promise<void> {
  await retirerFichiersBruts(chemins);
}

async function nettoyerEnvoiIncomplet(chemins: string[]) {
  if (!await retirerFichiersBruts(chemins)) {
    for (const chemin of chemins) nettoyagesEnAttente.add(chemin);
    throw new ErreurPhoto("Le nettoyage des fichiers incomplets a échoué ; réessaie quand la connexion revient.");
  }
  for (const chemin of chemins) nettoyagesEnAttente.delete(chemin);
}

export async function envoyerPhoto(fichier: File, options: OptionsPhoto = {}): Promise<string> {
  await reprendreNettoyage();
  options.progression?.(0);
  const variantes = await preparerPhoto(fichier, options);
  const chemin = cheminFormat(nomAleatoire(), variantes[0]?.blob.type ?? "");
  try {
    await envoyerCopies(chemin, variantes, options);
    return chemin;
  } catch (erreur) {
    await nettoyerEnvoiIncomplet([chemin]);
    throw erreur;
  }
}

export async function mesurerPhoto(fichier: File): Promise<{ largeur: number; hauteur: number }> {
  const { image, largeur, hauteur } = await lirePhoto(fichier);
  image.close();
  return { largeur, hauteur };
}

/** Indication d'affichage seulement ; l'encodage teste chaque pixel de la copie. */
export async function estTransparente(fichier: File): Promise<boolean> {
  if (!["image/png", "image/webp"].includes(fichier.type.toLowerCase())) return false;
  let image: ImageBitmap | undefined;
  const canvas = document.createElement("canvas");
  try {
    image = await createImageBitmap(fichier, { imageOrientation: "from-image" });
    canvas.width = 96; canvas.height = 96;
    const contexte = canvas.getContext("2d", { willReadFrequently: true });
    if (!contexte) return false;
    contexte.drawImage(image, 0, 0, 96, 96);
    const points = contexte.getImageData(0, 0, 96, 96).data;
    let transparents = 0;
    for (let i = 3; i < points.length; i += 4) if ((points[i] ?? 255) < 128) transparents++;
    return transparents > (96 * 96) / 50;
  } catch { return false; }
  finally { image?.close(); canvas.width = 0; canvas.height = 0; }
}
