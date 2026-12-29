import {TexteSecours} from "@/components/site/TexteSecours";
import {SignalVisite} from "@/components/site/SignalVisite";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import {useEffect,useState} from "react";
import type { ReactNode } from "react";

import { DESCRIPTION_SITE, LIENS_ICONES, NOM_SITE } from "@/lib/marque";
import { LANGUE_DEPART } from "@/lib/catalogue";
import { requeteAccueil, requeteCatalogue, requeteSite } from "@/lib/catalogue-requetes";
import { FermetureSite } from "@/components/site/FermetureSite";
import { adressePhoto } from "@/lib/photos";
import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground"><TexteSecours cle="general.page_introuvable"/></h2>
        <p className="mt-2 text-sm text-muted-foreground">
          <TexteSecours cle="general.page_absente"/>
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <TexteSecours cle="general.retour_accueil"/>
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          <TexteSecours cle="general.page_erreur"/>
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          <TexteSecours cle="general.page_erreur"/>
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <TexteSecours cle="general.reessayer"/>
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            <TexteSecours cle="general.retour_accueil"/>
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  beforeLoad: async ({ context, location }) => {
    if (location.pathname === "/" || location.pathname.startsWith("/admin")) return;
    // Sur le serveur, les produits partent en même temps que les réglages du site.
    if (typeof window === "undefined" && location.pathname === "/catalogue") {
      void context.queryClient.prefetchQuery(requeteCatalogue);
      void context.queryClient.prefetchQuery(requeteAccueil);
    }
    await context.queryClient.ensureQueryData(requeteSite);
  },
  head: () => ({
    // Valeurs de secours neutres : le nom et la description réels viennent de la table apparence.
    // La consigne noindex est rendue par le serveur, donc présente dans le HTML reçu.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-visual" },
      { name: "robots", content: "noindex,nofollow" },
      { title: NOM_SITE },
      { name: "description", content: DESCRIPTION_SITE },
      { property: "og:title", content: NOM_SITE },
      { property: "og:description", content: DESCRIPTION_SITE },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "apple-mobile-web-app-title", content: NOM_SITE },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      ...LIENS_ICONES,
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg?v=3" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  // Le cache restauré donne la même langue au serveur et au premier rendu du navigateur.
  const router = useRouter();
  const site = router.options.context.queryClient.getQueryData<{ langue?: string;icone?:string|null }>(["site"]);
  const amorce=`(()=>{try{const l=localStorage.getItem("langue-site");if((l==="fr"||l==="nl"||l==="en")&&l!==${JSON.stringify(site?.langue??LANGUE_DEPART)}){const c=/(?:^|;\\s*)langue=(fr|nl|en)(?:;|$)/.exec(document.cookie);if(c?.[1]!==l){document.cookie="langue="+l+"; path=/; max-age=31536000; samesite=lax";if(/(?:^|;\\s*)langue=(fr|nl|en)(?:;|$)/.exec(document.cookie)?.[1]===l)location.reload();}}}catch{}})()`;
  const client=["/","/catalogue","/panier","/confirmation"].includes(router.state.location.pathname);
  return (
    <html lang={site?.langue ?? LANGUE_DEPART}>
      <head>
        {client&&<script dangerouslySetInnerHTML={{__html:amorce}}/>}
        <HeadContent />
        {site?.icone&&<><link rel="icon" href={adressePhoto(site.icone,600)}/><link rel="apple-touch-icon" href={adressePhoto(site.icone,600)}/></>}
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <AccesSite />
    </QueryClientProvider>
  );
}

function AccesSite() {
  const pathname = useRouterState({select:s=>s.location.pathname});
  const admin = pathname === '/admin' || pathname.startsWith('/admin/');
  const {data:site,isError,isPending,refetch} = useQuery({...requeteSite,enabled:!admin,refetchOnMount:false});
  const [delai,setDelai]=useState(false);
  useEffect(()=>{
    setDelai(false);
    if(!isPending)return;
    const minuteur=window.setTimeout(()=>setDelai(true),8000);
    return()=>window.clearTimeout(minuteur);
  },[isPending,isError]);
  if (admin) return <Outlet/>;
  if (!site && (isError || delai)) return <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground"><div className="max-w-md text-center"><p role="alert" className="text-lg"><TexteSecours cle="general.site_erreur"/></p><button type="button" onClick={()=>{setDelai(false);void refetch();}} className="mt-6 inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-base font-medium text-primary-foreground"><TexteSecours cle="general.reessayer"/></button></div></main>;
  if (!site) return <main className="flex min-h-screen items-center justify-center bg-background px-6 text-foreground"><p role="status" className="text-lg"><TexteSecours cle="general.chargement"/></p></main>;
  if (!site.ouverte) return <FermetureSite site={site}/>;
  return <><SignalVisite/><Outlet/></>;
}
