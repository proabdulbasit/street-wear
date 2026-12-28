import { useEffect, useRef, useState, type ReactNode } from "react";

import { arrêterCycles, reprendreCycles, réveillerCycles } from "./bulles-cycle";
import { cn } from "@/lib/utils";

const PAUSE_APRES_GESTE = 8000;

/**
 * Promos qui glissent au doigt, avec flèches et points, et passage automatique.
 * La promo change pendant que ses infos sont absentes (entre 6,5 et 6,9 s du cycle de 7 s),
 * puis les infos de la suivante arrivent 0,3 s après. Une seule promo : ni points, ni flèches.
 */
export function CarrouselPromos({
  nom,
  titres,
  textes,
  variante,
  children,
}: {
  /** Nom de la zone pour les lecteurs d'écran. */
  nom: string;
  /** Titre de chaque promo, dans l'ordre : un par bulle. */
  titres: readonly string[];
  textes: { precedente: string; suivante: string; numero: (n: number, titre: string) => string };
  variante?: "catalogue";
  children: ReactNode;
}) {
  const zone = useRef<HTMLElement>(null);
  const piste = useRef<HTMLDivElement>(null);
  const pause = useRef(0);
  const dessus = useRef(false);
  const finGeste=useRef(0);
  const indexCourant=useRef(0);
  const [courante, setCourante] = useState(0);
  const nombre = titres.length;

  const page = () => {
    const p = piste.current;
    return p && p.clientWidth > 0 ? Math.round(p.scrollLeft / p.clientWidth) : 0;
  };
  const va = (rang: number) => {
    const p = piste.current;
    if (!p || nombre === 0) return;
    const calme = window.matchMedia("(prefers-reduced-motion:reduce)").matches;
    p.scrollTo({ left: ((rang + nombre) % nombre) * p.clientWidth, behavior: calme ? "auto" : "smooth" });
  };
  const geste = () => {
    pause.current = performance.now() + PAUSE_APRES_GESTE;
    const elements=Array.from(piste.current?.children??[]) as HTMLElement[];arrêterCycles(elements);window.clearTimeout(finGeste.current);finGeste.current=window.setTimeout(()=>reprendreCycles(elements),150);
  };

  useEffect(() => {
    const p = piste.current;
    const section = zone.current;
    if (!p || !section) return;
    const calme = window.matchMedia("(prefers-reduced-motion:reduce)").matches;
    const rang = () => (p.clientWidth > 0 ? Math.round(p.scrollLeft / p.clientWidth) : 0);

    // Rotation du téléphone ou changement de taille : la promo affichée reste bien calée.
    let calee = 0;
    let largeur = p.clientWidth;
    const auDefilement = () => {
      if (p.clientWidth === largeur) calee = rang();
      if(indexCourant.current!==rang()){indexCourant.current=rang();setCourante(rang());}
      réveillerCycles();
    };
    const taille = new ResizeObserver(() => {
      if (p.clientWidth === largeur) return;
      largeur = p.clientWidth;
      const garde = calee;
      p.scrollTo({ left: garde * largeur, behavior: "instant" });
      window.requestAnimationFrame(() => p.scrollTo({ left: garde * largeur, behavior: "instant" }));
    });
    taille.observe(p);
    p.addEventListener("scroll", auDefilement, { passive: true });
    const gestes = ["touchstart", "touchmove", "wheel"] as const;
    const noter = () => geste();
    for (const type of gestes) p.addEventListener(type, noter, { passive: true });
    const finir=()=>reprendreCycles(Array.from(p.children) as HTMLElement[]);
    p.addEventListener("touchend",finir);p.addEventListener("touchcancel",finir);

    const focusClavier = () => {
      try {
        return section.matches(":focus-within:has(:focus-visible)");
      } catch {
        return section.contains(document.activeElement);
      }
    };

    const promos=Array.from(p.children) as HTMLElement[];
    for(const [i,e] of promos.entries()){e.style.setProperty("--depart",i===0?"1.4s":".3s");e.classList.add("boucle");}
    réveillerCycles();
    const auCache=(event:Event)=>{const e=promos[rang()];if(event.target!==e||e?.dataset["textePhase"]!=="cache"||promos.length<2||calme||document.hidden||dessus.current||performance.now()<pause.current||focusClavier())return;p.scrollTo({left:((rang()+1)%promos.length)*p.clientWidth,behavior:"smooth"});};
    p.addEventListener("bulle:phase",auCache);

    return () => {
      p.removeEventListener("bulle:phase",auCache);
      window.clearTimeout(finGeste.current);
      taille.disconnect();
      p.removeEventListener("scroll", auDefilement);
      for (const type of gestes) p.removeEventListener(type, noter);
      p.removeEventListener("touchend",finir);p.removeEventListener("touchcancel",finir);
    };
  }, [nombre]);

  if (nombre === 0) return null;

  return (
    <section
      ref={zone}
      aria-label={nom}
      className={cn("promos", variante)}
      onMouseEnter={() => {
        if (window.matchMedia("(hover:hover)").matches) dessus.current = true;
      }}
      onMouseLeave={() => {
        if (!dessus.current) return;
        dessus.current = false;
        pause.current = performance.now() + 2000;
      }}
    >
      <div ref={piste} className="piste" data-testid="piste-promos">
        {children}
      </div>
      {nombre > 1 ? (
        <>
          <button
            type="button"
            className="fleche g"
            aria-label={textes.precedente}
            onClick={() => {
              geste();
              va(page() - 1);
            }}
          >
            <svg viewBox="0 0 22 22" aria-hidden="true">
              <path d="M14 5l-6 6 6 6" />
            </svg>
          </button>
          <button
            type="button"
            className="fleche d"
            aria-label={textes.suivante}
            onClick={() => {
              geste();
              va(page() + 1);
            }}
          >
            <svg viewBox="0 0 22 22" aria-hidden="true">
              <path d="M8 5l6 6-6 6" />
            </svg>
          </button>
          <div className="points">
            {titres.map((titre, rang) => (
              <button
                key={rang}
                type="button"
                aria-label={textes.numero(rang + 1, titre)}
                aria-current={rang === courante}
                onClick={() => {
                  geste();
                  va(rang);
                }}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
