import {TexteSecours} from "@/components/site/TexteSecours";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useRouter, type ErrorComponentProps } from "@tanstack/react-router";

import { Confirmation } from "@/components/site/Confirmation";
import { SiteClient } from "@/components/site/Site";
import { requeteSite } from "@/lib/catalogue-requetes";
import { DESCRIPTION_SITE, MANIFEST_SITE, NOM_SITE } from "@/lib/marque";

export const Route = createFileRoute("/confirmation")({
  loader: async ({ context }) => {
    const site = await context.queryClient.ensureQueryData(requeteSite);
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
  component: PageConfirmation,
  errorComponent: ErreurConfirmation,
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

function ErreurConfirmation({ reset }: ErrorComponentProps) {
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

function PageConfirmation() {
  const { data: site } = useSuspenseQuery(requeteSite);
  return (
    <SiteClient site={site}>
      <Confirmation />
    </SiteClient>
  );
}
