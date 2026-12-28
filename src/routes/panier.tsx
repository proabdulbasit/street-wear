import {TexteSecours} from "@/components/site/TexteSecours";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, useCanGoBack, useRouter, type ErrorComponentProps } from "@tanstack/react-router";

import { Panier } from "@/components/site/Panier";
import { SiteClient } from "@/components/site/Site";
import { requeteSite } from "@/lib/catalogue-requetes";
import { DESCRIPTION_SITE, MANIFEST_SITE, NOM_SITE } from "@/lib/marque";

export const Route = createFileRoute("/panier")({
  loader: async ({ context }) => {
    const site = await context.queryClient.ensureQueryData(requeteSite);
    // Boutique fermée : le catalogue affiche le message de fermeture.
    if (!site.ouverte) throw redirect({ to: "/catalogue" });
    return { nom: site.nom, description: site.description };
  },
  head: ({ loaderData }) => {
    const nom = loaderData?.nom ?? NOM_SITE;
    const description = loaderData?.description || DESCRIPTION_SITE;
    return {
      meta: [
        { title: nom },
        { name: "description", content: description },
        { property: "og:title", content: nom },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
      links: [MANIFEST_SITE],
    };
  },
  component: PagePanier,
  errorComponent: ErreurPanier,
  notFoundComponent: () => <Erreur />,
});

function Erreur({ surReessayer }: { surReessayer?: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <p className="text-base text-muted-foreground"><TexteSecours cle="general.page_erreur"/></p>
        {surReessayer ? (
          <button
            type="button"
            onClick={surReessayer}
            className="inline-flex h-12 items-center rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground"
          >
            <TexteSecours cle="general.reessayer"/>
          </button>
        ) : null}
      </div>
    </main>
  );
}

function ErreurPanier({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <Erreur
      surReessayer={() => {
        void router.invalidate();
        reset();
      }}
    />
  );
}

function PagePanier() {
  const { data: site } = useSuspenseQuery(requeteSite);
  const router = useRouter();
  const peutReculer = useCanGoBack();
  // La croix ramène là d'où le client vient (le catalogue, au même endroit) ; sinon au catalogue.
  const fermer = () => {
    if (peutReculer) router.history.back();
    else void router.navigate({ to: "/catalogue" });
  };
  return (
    <SiteClient site={site}>
      <Panier surFermer={fermer} />
    </SiteClient>
  );
}
