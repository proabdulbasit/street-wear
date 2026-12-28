import { Link } from "@tanstack/react-router";
import { SlidersHorizontal } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

import { cn } from "@/lib/utils";

import { useSite } from "./Site";

const useMiseEnPage = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function BarreCategories({
  code,
  pack,
  sousEntete,
  filtresVisibles,
  nombreFiltres,
  surFiltres,
}: {
  /** Code de la catégorie choisie, vide pour « Tout ». */
  code: string;
  /** Pack suivi (arrivée par sa bulle) : gardé dans l'adresse en changeant de catégorie. */
  pack?: string;
  /** Vrai quand l'en-tête est affiché : la barre se colle juste dessous. */
  sousEntete: boolean;
  filtresVisibles: boolean;
  nombreFiltres: number;
  surFiltres: () => void;
}) {
  const { site, t, nomCategorie, langue } = useSite();
  const piste = useRef<HTMLDivElement>(null);
  const [pilule, setPilule] = useState<{ gauche: number; largeur: number } | null>(null);
  const [anime, setAnime] = useState(false);

  const [espace,setEspace]=useState(2);
  const [bords,setBords]=useState({gauche:false,droite:false});
  // Les mots gardent leur largeur ; seuls les espaces s’adaptent à la place disponible.
  useMiseEnPage(()=>{
    const zone=piste.current;if(!zone)return;
    const bord=()=>{const gauche=zone.scrollLeft>1,droite=zone.scrollWidth-zone.clientWidth-zone.scrollLeft>1;setBords(p=>p.gauche===gauche&&p.droite===droite?p:{gauche,droite});};
    const mesurer=()=>{
      const mots=Array.from(zone.querySelectorAll<HTMLElement>('[data-mot-categorie]'));
      const texte=mots.reduce((n,m)=>n+m.getBoundingClientRect().width,0);
      const marge=Math.max(2,Math.min(16,Math.floor((zone.clientWidth-texte)/Math.max(1,mots.length*2)*4)/4));setEspace(p=>p===marge?p:marge);
      const actif=zone.querySelector<HTMLElement>('[data-actif="true"]');
      if(actif){const gauche=actif.offsetLeft,largeur=actif.offsetWidth;setPilule(p=>p&&Math.abs(p.gauche-gauche)<.25&&Math.abs(p.largeur-largeur)<.25?p:{gauche,largeur});zone.scrollTo({left:Math.max(0,gauche-(zone.clientWidth-largeur)/2),behavior:'auto'});}
      bord();setAnime(true);
    };
    mesurer();const observateur=new ResizeObserver(mesurer);observateur.observe(zone);for(const m of zone.querySelectorAll<HTMLElement>('[data-mot-categorie]'))observateur.observe(m);zone.addEventListener('scroll',bord,{passive:true});return()=>{observateur.disconnect();zone.removeEventListener('scroll',bord);};
  },[code,langue,site.categories,espace]);

  const choix = [{ code: "", nom: t("catalogue.tout") }].concat(
    site.categories.map((c) => ({ code: c.code, nom: nomCategorie(c) })),
  );

  return (
    <nav
      aria-label={t("catalogue.categories")}
      data-testid="barre-categories"
      className="sticky z-30 transition-[top] duration-300 ease-out"
      style={{ top: sousEntete ? "var(--haut-site, var(--entete))" : "0px" }}
    >
      <div className="mx-auto max-w-6xl px-3 py-2">
        <div className="flex items-center gap-1 rounded-full bg-card p-1 shadow-[0_6px_20px_-12px_rgb(0_0_0/0.35)]">
          <div className="relative min-w-0 flex-1">
          <div ref={piste} data-testid="piste-categories" style={{"--categories-espace":`${espace}px`} as CSSProperties} className="sans-barre relative flex w-full overflow-x-auto rounded-full">
            {pilule ? (
              <span
                aria-hidden
                data-testid="pilule"
                className={cn(
                  "pointer-events-none absolute inset-y-0 left-0 rounded-full bg-primary",
                  anime && "transition-[transform,width] duration-300 ease-out",
                )}
                style={{ width: pilule.largeur, transform: `translateX(${pilule.gauche}px)` }}
              />
            ) : null}
            {choix.map((c) => {
              const actif = c.code === code;
              return (
                <Link
                  key={c.code}
                  to="/catalogue"
                  resetScroll={false}
                  onClick={()=>window.dispatchEvent(new CustomEvent("catalogue:categorie",{detail:c.code}))}
                  search={{ ...(c.code ? { cat: c.code } : {}), ...(pack ? { pack } : {}) }}
                  // Le choix actif est décidé ici, pas par l'adresse : « Tout » ne doit pas rester actif partout.
                  activeOptions={{ exact: true, includeSearch: true }}
                  activeProps={{}}
                  aria-current={actif ? "page" : "false"}
                  data-actif={actif}
                  className={cn(
                    "relative z-10 inline-flex h-11 shrink-0 items-center rounded-full px-(--categories-espace) text-sm font-semibold whitespace-nowrap transition-colors duration-300",
                    actif ? "text-primary-foreground" : "text-foreground",
                    actif && !pilule && "bg-primary",
                  )}
                >
                  <span data-mot-categorie>{c.nom}</span>
                </Link>
              );
            })}
          </div>
          <span aria-hidden data-testid="suite-categories" className="categories-voile droite" hidden={!bords.droite}/><span aria-hidden className="categories-voile gauche" hidden={!bords.gauche}/>
          </div>
          {filtresVisibles ? (
            <button
              type="button"
              onClick={surFiltres}
              aria-label={t("catalogue.filtres")}
              className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-background text-foreground"
            >
              <SlidersHorizontal className="size-5" aria-hidden />
              {nombreFiltres > 0 ? (
                <span
                  aria-hidden
                  className="absolute -top-0.5 -right-0.5 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold leading-none text-accent"
                >
                  {nombreFiltres}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>
      </div>
    </nav>
  );
}
