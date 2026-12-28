import {TexteSecours} from "@/components/site/TexteSecours";
import { keepPreviousData, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useCanGoBack, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { Promos } from "@/components/site/Accueil";
import { BarreCategories } from "@/components/site/BarreCategories";
import { Entete, useEnteteCachee } from "@/components/site/Entete";
import { FeuilleFiltres, PastillesFiltres } from "@/components/site/FeuilleFiltres";
import { FicheProduit } from "@/components/site/FicheProduit";
import { Grille } from "@/components/site/Grille";
import { usePanier } from "@/components/site/panier-appareil";
import { RappelCatalogue } from "@/components/site/RappelCatalogue";
import { Recherche } from "@/components/site/Recherche";
import { SiteClient, useSite } from "@/components/site/Site";
import { aDesFiltres, categorieParCode, filtresApplicables, type Filtres } from "@/lib/catalogue";
import { nombreDePieces } from "@/lib/panier";
import { cn } from "@/lib/utils";
import { requeteAccueil, requeteFacettes, requeteListe, requeteSite } from "@/lib/catalogue-requetes";

type RechercheCatalogue = { cat?: string; t?: string[]; m?: string[]; p?: string; pack?: string };

function listeDeTextes(valeur: unknown, longueur: number): string[] {
  const liste = Array.isArray(valeur) ? valeur : valeur === undefined || valeur === null ? [] : [valeur];
  return liste
    .filter((v): v is string | number => typeof v === "string" || typeof v === "number")
    .map((v) => String(v).slice(0, longueur))
    .filter((v) => v !== "")
    .slice(0, 40);
}
import { DESCRIPTION_SITE, MANIFEST_SITE, NOM_SITE } from "@/lib/marque";

export const Route = createFileRoute("/catalogue")({
  validateSearch: (s: Record<string, unknown>): RechercheCatalogue => {
    const resultat: RechercheCatalogue = {};
    const cat = s["cat"];
    if (typeof cat === "string" && /^[a-z]{2,4}$/.test(cat)) resultat.cat = cat;
    const t = listeDeTextes(s["t"], 12);
    if (t.length > 0) resultat.t = t;
    const m = listeDeTextes(s["m"], 40);
    if (m.length > 0) resultat.m = m;
    const p = s["p"];
    if (typeof p === "string" && /^[A-Z]{2,4}-\d{1,6}$/.test(p)) resultat.p = p;
    const pack = s["pack"];
    if (typeof pack === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(pack)) resultat.pack = pack;
    return resultat;
  },
  loaderDeps: () => ({}),
  shouldReload: false,
  loader: async ({ context, location }) => {
    const bruts:Record<string,unknown>=location.search;
    const deps={cat:typeof bruts["cat"]==="string"?bruts["cat"]:"",t:listeDeTextes(bruts["t"],12),m:listeDeTextes(bruts["m"],40)};
    const site = await context.queryClient.ensureQueryData(requeteSite);
    const categorie = categorieParCode(site.categories, deps.cat);
    const filtres: Filtres = { cat: categorie?.code ?? "", ...filtresApplicables(categorie, deps.t, deps.m) };
    await Promise.all([
      context.queryClient.ensureQueryData(requeteAccueil),
      context.queryClient.ensureInfiniteQueryData({ ...requeteListe(filtres), revalidateIfStale: true }),
      aDesFiltres(categorie)
        ? context.queryClient.fetchQuery(requeteFacettes(filtres.cat))
        : Promise.resolve(),
    ]);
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
  component: PageCatalogue,
  errorComponent: ErreurCatalogue,
  notFoundComponent: () => <ErreurSimple />,
});

function ErreurSimple({ surReessayer }: { surReessayer?: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <p className="text-base text-muted-foreground"><TexteSecours cle="general.catalogue_erreur"/></p>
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

function ErreurCatalogue({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <ErreurSimple
      surReessayer={() => {
        void router.invalidate();
        reset();
      }}
    />
  );
}

function PageCatalogue() {
  const { data: site } = useSuspenseQuery(requeteSite);
  return (
    <SiteClient site={site} avecEntete>
      <Catalogue />
    </SiteClient>
  );
}

function Catalogue() {
  const { site } = useSite();
  const { data: accueil } = useSuspenseQuery(requeteAccueil);
  const recherche = Route.useSearch();
  const navigate = Route.useNavigate();
  const cachee = useEnteteCachee();
  const router = useRouter();
  const peutReculer = useCanGoBack();
  const pieces = nombreDePieces(usePanier());
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const [rechercheOuverte, setRechercheOuverte] = useState(false);

  const categorie = categorieParCode(site.categories, recherche.cat ?? "");
  const { t: tailles, m: modeles } = filtresApplicables(categorie, recherche.t ?? [], recherche.m ?? []);
  const filtres: Filtres = { cat: categorie?.code ?? "", t: tailles, m: modeles };
  const avecFiltres = aDesFiltres(categorie);
  const {data:facettesActives}=useQuery({...requeteFacettes(filtres.cat),enabled:avecFiltres});
  useEffect(()=>{if(!facettesActives||!recherche.m?.length)return;const disponibles=new Set(facettesActives.modeles);const gardees=recherche.m.filter(m=>disponibles.has(m));if(gardees.length!==recherche.m.length)void navigate({to:".",replace:true,resetScroll:false,search:prev=>{const {m:_m,...reste}=prev;return {...reste,...(gardees.length?{m:gardees}:{})};}});},[facettesActives,recherche.m,navigate]);

  const appliquer = (t: string[], m: string[]) => {
    const propres = filtresApplicables(categorie, t, m);
    void navigate({
      to: ".",
      search: {
        ...(filtres.cat ? { cat: filtres.cat } : {}),
        ...(propres.t.length > 0 ? { t: propres.t } : {}),
        ...(propres.m.length > 0 ? { m: propres.m } : {}),
        ...(recherche.pack ? { pack: recherche.pack } : {}),
      },
      replace: true,
      resetScroll: false,
    });
  };

  // Fermer la fiche revient à l'adresse d'avant, comme le bouton Retour ; si la fiche a été ouverte
  // par un lien direct, on retire seulement le produit de l'adresse.
  const fermerFiche = () => {
    if (peutReculer) {
      router.history.back();
      return;
    }
    void navigate({
      to: ".",
      search: ({ p: _produit, ...reste }) => reste,
      replace: true,
      resetScroll: false,
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Entete
        cachee={cachee}
        nombrePanier={pieces}
        {...(site.ouverte ? { surRecherche: () => setRechercheOuverte(true) } : {})}
      />

      {/* La même bulle promo que sur l'accueil : elle défile avec la page. */}
      {site.ouverte && accueil.promos.length > 0 ? (
        <div className="mx-auto max-w-6xl px-3 pt-1 pb-1">
          <Promos promos={accueil.promos} variante="catalogue" />
        </div>
      ) : null}

      {site.ouverte ? (
        <BarreCategories
          code={filtres.cat}
          {...(recherche.pack ? { pack: recherche.pack } : {})}
          sousEntete={!cachee}
          filtresVisibles={avecFiltres}
          nombreFiltres={tailles.length + modeles.length}
          surFiltres={() => setFiltresOuverts(true)}
        />
      ) : null}

      {/* 110 px libres en bas : le rappel du panier ne cache jamais les derniers articles. */}
      <main className={cn("mx-auto max-w-6xl px-3 pt-1", pieces > 0 ? "pb-[110px]" : "pb-16")}>
        {site.ouverte ? (
          <>
            <PastillesFiltres
              tailles={tailles}
              modeles={modeles}
              marques={facettesActives?.marques??[]}
              surRetirer={(genre, valeur) =>
                appliquer(
                  genre === "t" ? tailles.filter((v) => v !== valeur) : tailles,
                  genre === "m" ? modeles.filter((v) => v !== valeur) : modeles,
                )
              }
            />
            <Grille filtres={filtres} surEffacer={() => appliquer([], [])} />
          </>
        ) : null}
      </main>

      {categorie && avecFiltres ? (
        <FiltresCategorie
          ouverte={filtresOuverts}
          surFermer={() => setFiltresOuverts(false)}
          code={categorie.code}
          tailles={tailles}
          modeles={modeles}
          surValider={(t, m) => {
            setFiltresOuverts(false);
            appliquer(t, m);
          }}
        />
      ) : null}
      {site.ouverte ? (
        <>
          <Recherche ouverte={rechercheOuverte} surFermer={() => setRechercheOuverte(false)} />
          <FicheProduit reference={recherche.p} surFermer={fermerFiche} />
          <RappelCatalogue cache={recherche.p !== undefined || filtresOuverts || rechercheOuverte} />
        </>
      ) : null}
    </div>
  );
}

function FiltresCategorie({
  code,
  ...reste
}: {
  code: string;
  ouverte: boolean;
  surFermer: () => void;
  tailles: string[];
  modeles: string[];
  surValider: (tailles: string[], modeles: string[]) => void;
}) {
  const { site } = useSite();
  const { data: facettes } = useQuery({...requeteFacettes(code),placeholderData:keepPreviousData});
  const categorie = categorieParCode(site.categories, code);
  if (!categorie || !facettes) return null;
  return <FeuilleFiltres {...reste} categorie={categorie} facettes={facettes} />;
}
