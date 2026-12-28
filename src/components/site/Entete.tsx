import {SelecteurLangue} from "./SelecteurLangue";
import { Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { LANGUES, type Langue } from "@/lib/catalogue";
import { LOGO_SITE } from "@/lib/marque";
import { adressePhoto } from "@/lib/photos";
import { cn } from "@/lib/utils";

import { IconeLoupe, IconePanier } from "./icones";
import { useSite } from "./Site";
import { BanderoleSite } from "./BanderoleSite";

const useMiseEnPage = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Vrai quand on descend dans la page, faux dès qu'on remonte ou qu'on est tout en haut. */
export function useEnteteCachee(): boolean {
  const [cachee, setCachee] = useState(false);
  const dernier = useRef(0);

  useEffect(() => {
    dernier.current = window.scrollY;
    let prevu = 0;let ancrage=false;const noterAncrage=()=>{ancrage=true;};
    const mesurer = () => {
      prevu = 0;
      const y = Math.max(0, window.scrollY);
      if(ancrage){ancrage=false;dernier.current=y;return;}
      const ecart = y - dernier.current;
      if (y < 64) setCachee(false);
      else if (ecart > 6) setCachee(true);
      else if (ecart < -6) setCachee(false);
      if (Math.abs(ecart) > 6 || y < 64) dernier.current = y;
    };
    const auDefilement = () => {
      if (prevu === 0) prevu = window.requestAnimationFrame(mesurer);
    };
    window.addEventListener("scroll", auDefilement, { passive: true });
    window.addEventListener("catalogue:ancrer",noterAncrage);
    return () => {
      window.removeEventListener("scroll", auDefilement);
      window.removeEventListener("catalogue:ancrer",noterAncrage);
      if (prevu !== 0) window.cancelAnimationFrame(prevu);
    };
  }, []);

  return cachee;
}

// Chaque langue s'écrit dans sa propre langue : ces noms ne se traduisent pas.
const NOMS_LANGUES: Record<Langue, string> = { fr: "Français", nl: "Nederlands", en: "English" };

const BOUTON =
  "relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-card active:bg-card";

export function Entete({
  cachee,
  nombrePanier,
  surRecherche,
}: {
  cachee: boolean;
  nombrePanier: number;
  surRecherche?: () => void;
}) {
  const { site, langue, changerLangue, t } = useSite();
  const [focus, setFocus] = useState(false);
  const hautRef = useRef<HTMLDivElement>(null);

  useMiseEnPage(() => {
    const el = hautRef.current;
    if (!el) return;
    const maj = () => document.documentElement.style.setProperty("--haut-site", `${el.offsetHeight}px`);
    maj();
    const observateur = new ResizeObserver(maj);
    observateur.observe(el);
    return () => {
      observateur.disconnect();
      document.documentElement.style.removeProperty("--haut-site");
    };
  }, []);

  return (
    <div
      ref={hautRef}
      onFocus={() => setFocus(true)}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false); }}
      className={cn(
        "haut-site transition-transform duration-300 ease-out",
        cachee && !focus && "-translate-y-full",
      )}
    >
      <BanderoleSite />
      <header className="bg-background/90">
      <div className="mx-auto grid h-(--entete) max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3">
        {/* La place restante à gauche des boutons : le logo s'y réduit en proportion. */}
        <div className="entete-place">
          <Link
            to="/"
            aria-label={t("entete.accueil")}
            className="inline-flex min-h-11 items-center rounded-lg"
          >
            {/* Logo choisi dans le panel, sinon le logo de départ. Les dimensions évitent tout saut de l'en-tête. */}
            {site.logo && site.logo !== LOGO_SITE.src ? (
              <img src={adressePhoto(site.logo, 600)} alt={site.nom} className="entete-logo" />
            ) : (
              <img
                src={LOGO_SITE.src}
                alt={site.nom}
                width={LOGO_SITE.width}
                height={LOGO_SITE.height}
                decoding="async"
                fetchPriority="high"
                className="entete-logo"
              />
            )}
          </Link>
        </div>

        <div className="flex shrink-0 items-center">
          <SelecteurLangue/>
          {surRecherche ? (
            <button
              type="button"
              aria-label={t("entete.recherche")}
              onClick={surRecherche}
              className={BOUTON}
            >
              <IconeLoupe />
            </button>
          ) : null}
          <Link
            to="/panier"
            aria-label={
              nombrePanier > 0 ? t("entete.panier.nombre", { n: nombrePanier }) : t("entete.panier")
            }
            className={BOUTON}
          >
            <IconePanier data-testid="icone-panier" />
            {/* Étiquette posée par-dessus : elle ne déplace jamais le cabas. */}
            {nombrePanier > 0 ? (
              <span
                aria-hidden
                data-testid="nombre-panier"
                className="absolute top-[5px] left-6 h-[13px] min-w-[18px] bg-accent pr-1 pl-1.5 text-center font-display text-[9.5px] leading-[13px] font-normal text-accent-foreground [clip-path:polygon(5px_0,100%_0,100%_100%,5px_100%,0_50%)]"
              >
                {Math.min(nombrePanier, 99)}
              </span>
            ) : null}
          </Link>
        </div>
      </div>
      </header>
    </div>
  );
}
