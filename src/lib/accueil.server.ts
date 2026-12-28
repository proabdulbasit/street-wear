// Lecture de l'accueil, côté serveur seulement : les bulles actives, leurs photos et leurs liens.
import { clientServeur } from "@/lib/backend.server";
import { composerAccueil, type AccueilPublic } from "@/lib/accueil";
import { lireCategories } from "@/lib/catalogue.server";

const VIDE: AccueilPublic = { promos: [], categories: [] };

export async function lireAccueil(): Promise<AccueilPublic> {
  const client = clientServeur();
  const [fermeture, bulles, packs, categories] = await Promise.all([
    client.rpc("fermeture_publique"),
    client
      .from("bulles")
      .select(
        "id, type, pack_id, categorie_id, titre, titre_nl, titre_en, sous_titre, sous_titre_nl, sous_titre_en, prix_centimes, couleur, type_photo, lien, actif, ordre, reglages_visuels, bulle_photos(chemin, place, centre_x, centre_y, zoom, largeur, hauteur, ordre)",
      )
      .eq("actif", true)
      .order("ordre"),
    client
      .from("packs")
      .select("id, prix_centimes, actif, debut, fin, afficher_bulle, pack_lignes(categorie_id, ordre)")
      .eq("actif", true),
    lireCategories(),
  ]);
  if (fermeture.error || bulles.error || packs.error) throw new Error("Lecture de l'accueil impossible");
  if (fermeture.data?.[0]?.boutique_ouverte === false) return VIDE;
  return composerAccueil(
    (bulles.data ?? []).map(({ bulle_photos, ...b }) => ({ ...b, photos: bulle_photos })),
    (packs.data ?? []).map(({ pack_lignes, ...p }) => ({ ...p, lignes: pack_lignes })),
    categories.map((c) => ({ id: c.id, code: c.code })),
    Date.now(),
  );
}
