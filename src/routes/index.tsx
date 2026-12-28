import {TexteSecours} from "@/components/site/TexteSecours";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";

import { Accueil } from "@/components/site/Accueil";
import { Entete } from "@/components/site/Entete";
import { usePanier } from "@/components/site/panier-appareil";
import { chargerAccueilSite } from "@/lib/accueil.functions";
const Recherche=lazy(()=>import("@/components/site/Recherche").then(m=>({default:m.Recherche})));
import { SiteClient } from "@/components/site/Site";
import { requeteAccueil, requeteListe, requeteSite } from "@/lib/catalogue-requetes";
import { nombreDePieces } from "@/lib/panier-format";
import { DESCRIPTION_SITE, MANIFEST_SITE, NOM_SITE } from "@/lib/marque";

export const Route = createFileRoute("/")({
  loader: async ({ context }) => {
    const {site,accueil}=await context.queryClient.fetchQuery({queryKey:["accueil","ouverture"],queryFn:()=>chargerAccueilSite(),staleTime:0});
    context.queryClient.setQueryData(requeteSite.queryKey,site);context.queryClient.setQueryData(requeteAccueil.queryKey,accueil);
    // Boutique fermée ou aucune bulle active : le catalogue sert d'accueil (il affiche le message de fermeture).
    if (!site.ouverte || accueil.promos.length + accueil.categories.length === 0) {
      throw redirect({ to: "/catalogue" });
    }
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
      links: [MANIFEST_SITE,{rel:"preload",href:"/polices/archivo-black-latin-400-normal.woff2",as:"font",type:"font/woff2",crossOrigin:"anonymous"}],
    };
  },
  component: PageAccueil,
  errorComponent: ErreurAccueil,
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

function ErreurAccueil({ reset }: ErrorComponentProps) {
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

function PageAccueil() {
  const queryClient = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    const id = window.setTimeout(() => {
      void queryClient.prefetchInfiniteQuery(requeteListe({ cat: "", t: [], m: [] }));
      void router.preloadRoute({ to: "/catalogue" }).catch(() => {});
    }, 400);
    return () => window.clearTimeout(id);
  }, [queryClient, router]);
  const { data: site } = useSuspenseQuery({...requeteSite,refetchOnMount:false});
  const { data: accueil } = useSuspenseQuery({...requeteAccueil,refetchOnMount:false});
  const [rechercheChargee,setRechercheChargee]=useState(false);
  const [rechercheOuverte, setRechercheOuverte] = useState(false);
  const pieces = nombreDePieces(usePanier());

  return (
    <SiteClient site={site} avecEntete>
      <div className="bg-background text-foreground">
        {/* L'accueil tient dans l'écran : l'en-tête reste toujours visible. */}
        <Entete cachee={false} nombrePanier={pieces} surRecherche={() => {setRechercheChargee(true);setRechercheOuverte(true);}} />
        <Accueil accueil={accueil} />
        {rechercheChargee?<Suspense fallback={null}><Recherche ouverte={rechercheOuverte} surFermer={() => setRechercheOuverte(false)} /></Suspense>:null}
      </div>
    </SiteClient>
  );
}
