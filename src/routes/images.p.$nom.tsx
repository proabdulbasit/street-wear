import { createFileRoute } from "@tanstack/react-router";

import { ESPACE_PHOTOS, NOM_PHOTO_VALIDE, typeFichierPhoto } from "@/lib/photos";

// Sert au public les photos de l'espace privé « photos », et rien d'autre.
// Les noms sont aléatoires et jamais réutilisés : le cache peut donc être très long.
export const Route = createFileRoute("/images/p/$nom")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const nom = params.nom;
        if (!NOM_PHOTO_VALIDE.test(nom)) {
          return new Response("Introuvable", { status: 404 });
        }
        const { clientServeur } = await import("@/lib/backend.server");
        const { data, error } = await clientServeur().storage.from(ESPACE_PHOTOS).download(nom);
        if (error || !data) {
          return new Response("Introuvable", {
            status: 404,
            headers: { "Cache-Control": "no-store" },
          });
        }
        return new Response(data, {
          status: 200,
          headers: {
            "Content-Type": typeFichierPhoto(nom),
            // Navigateur et réseau de l'hébergeur : un an. Le nom du fichier ne change jamais.
            "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
            "CDN-Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
          },
        });
      },
    },
  },
});
