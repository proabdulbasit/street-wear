import { useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { PAR_PAGE, filtrerCatalogue, versCarte, type Filtres } from "@/lib/catalogue";
import { requeteCatalogue } from "@/lib/catalogue-requetes";

import { CarteProduit } from "./CarteProduit";
import { useSite } from "./Site";

export const GRILLE =
  "grid grid-cols-2 items-start gap-x-2.5 gap-y-4 md:grid-cols-3 lg:grid-cols-4";

// Écrits seulement côté navigateur : le nombre de cartes déjà montrées par choix de filtres,
// et l'arrivée animée, jouée une seule fois par visite.
const dejaMontres = new Map<string, number>();
let arriveeJouee = false;

export function Grille({ filtres, surEffacer }: { filtres: Filtres; surEffacer: () => void }) {
  const { site, t } = useSite();
  const { data: lignes } = useSuspenseQuery(requeteCatalogue);
  const cle = JSON.stringify([filtres.cat, filtres.t, filtres.m]);
  const [, relancer] = useState(0);
  const montres = dejaMontres.get(cle) ?? PAR_PAGE;
  const tous = useMemo(
    () => filtrerCatalogue(lignes, site.categories, filtres),
    // `cle` résume les filtres : la liste ne se recalcule pas à chaque rendu.
    [lignes, site.categories, cle],
  );
  const produits = tous.slice(0, montres).map((l) => versCarte(l, site.categories));
  const encore = montres < tous.length;

  const [cleDepart] = useState(cle);
  const [anime, setAnime] = useState(() => !arriveeJouee);
  useEffect(() => {
    arriveeJouee = true;
    const id = window.setTimeout(() => setAnime(false), 900);
    return () => window.clearTimeout(id);
  }, []);
  const animer = anime && cle === cleDepart; // s'arrête dès qu'un filtre change

  const cadre = useRef<HTMLDivElement>(null);
  const encadrer = (contenu: ReactNode) => (
    <div ref={cadre} data-testid="grille-catalogue" style={{ minHeight: "calc(100svh - 64px)" }}>
      {contenu}
    </div>
  );
  const intention=useRef<string|null>(null);
  useEffect(()=>{const noter=(e:Event)=>{if(e instanceof CustomEvent)intention.current=String(e.detail);};window.addEventListener("catalogue:categorie",noter);return()=>window.removeEventListener("catalogue:categorie",noter);},[]);
  useEffect(()=>{const demandee=intention.current;intention.current=null;if(demandee!==filtres.cat)return;const barre=document.querySelector<HTMLElement>('[data-testid="barre-categories"]');const e=cadre.current;if(!barre||!e)return;const b=barre.getBoundingClientRect(),r=e.getBoundingClientRect();const top=parseFloat(getComputedStyle(barre).top)||0;if(b.top<=top+1&&r.top<b.bottom-2){const y=Math.max(0,window.scrollY+r.top-b.bottom);if(Math.abs(y-window.scrollY)>1){window.dispatchEvent(new Event("catalogue:ancrer"));window.scrollTo({top:y,behavior:"instant"});}}},[filtres.cat]);
  const repere = useRef<HTMLDivElement>(null);

  // Montre les 12 suivants un peu avant d'arriver en bas de la liste.
  useEffect(() => {
    const element = repere.current;
    if (!element || !encore) return;
    const observateur = new IntersectionObserver(
      (entrees) => {
        if (!entrees.some((e) => e.isIntersecting)) return;
        dejaMontres.set(cle, montres + PAR_PAGE);
        relancer((n) => n + 1);
      },
      { rootMargin: "600px 0px" },
    );
    observateur.observe(element);
    return () => observateur.disconnect();
  }, [cle, montres, encore]);

  if (produits.length === 0) {
    const filtre = filtres.t.length + filtres.m.length > 0;
    return encadrer(
      <div className="flex flex-col items-center gap-4 rounded-3xl bg-card px-6 py-14 text-center">
        <p className="text-base text-muted-foreground">
          {filtre ? t("filtres.sans_resultat") : t("catalogue.vide")}
        </p>
        {filtre ? (
          <button
            type="button"
            onClick={surEffacer}
            className="inline-flex h-12 items-center rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground"
          >
            {t("filtres.effacer")}
          </button>
        ) : null}
      </div>
    );
  }

  return encadrer(
    <>
      <ul className={GRILLE}>
        {produits.map((produit, rang) => (
          <li key={produit.id} className="min-w-0 carte-produit" style={{ "--i": Math.min(rang, 5), ...(!animer ? { animation: "none" } : {}) } as CSSProperties}>
            <CarteProduit produit={produit} rang={rang} />
          </li>
        ))}
      </ul>
      {encore ? <div ref={repere} className="h-px" /> : null}
    </>
  );
}
