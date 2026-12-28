import { useEffect, useRef, useState } from "react";

const LOGOS = {
  sac: "M5 8h14l1 13H4zM8.5 10V7a3.5 3.5 0 0 1 7 0v3",
  fleche: "M4 12h15M13 6l6 6-6 6",
};

/** Fait défiler le prix affiché jusqu'au nouveau total. */
function usePrixAnime(prix: number) {
  const [affiche, setAffiche] = useState(prix);
  const actuel = useRef(prix);

  useEffect(() => {
    const depart = actuel.current;
    if (depart === prix) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      actuel.current = prix;
      setAffiche(prix);
      return;
    }
    let image = 0;
    const debut = performance.now();
    const avance = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - debut) / 600));
      actuel.current = k < 1 ? depart + (prix - depart) * k : prix;
      setAffiche(k < 1 ? Math.round(actuel.current) : prix);
      if (k < 1) image = requestAnimationFrame(avance);
    };
    image = requestAnimationFrame(avance);
    return () => cancelAnimationFrame(image);
  }, [prix]);

  return affiche;
}

type Props = {
  gauche: string;
  droite: string;
  /** En euros. */
  prix: number;
  pieces: number;
  textePieces: string;
  formatPrix: (euros: number) => string;
  logo?: keyof typeof LOGOS;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
};

/** Barre noire arrondie avec la bulle du total au milieu : un seul bouton. */
export function BullePanier({
  gauche,
  droite,
  prix,
  pieces,
  textePieces,
  formatPrix,
  logo = "sac",
  onClick,
  disabled,
  type = "button",
}: Props) {
  const affiche = usePrixAnime(prix);
  const texte = formatPrix(affiche);

  return (
    <button
      type={type}
      className="bs"
      onClick={onClick}
      disabled={disabled}
      aria-label={`${gauche} ${droite}, ${textePieces}, ${formatPrix(prix)}`}
    >
      <span className="bs-barre">
        <span>{gauche}</span>
        <i />
        <span>{droite}</span>
      </span>
      <span className="bs-bulle">
        <span className="bs-onde" key={`onde-${prix}`} />
        <span className="bs-cercle" />
        <span className="bs-centre" key={`centre-${prix}`}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={LOGOS[logo]} />
          </svg>
          <b className={texte.length > 5 ? "bs-long" : undefined}>{texte}</b>
        </span>
        <span className="bs-nombre">{pieces}</span>
      </span>
    </button>
  );
}

/** Rappel en bas du catalogue : visible seulement quand le client est descendu. */
export function RappelPanier({
  gauche,
  prix,
  pieces,
  textePieces,
  formatPrix,
  panierOuvert,
  ouvrirPanier,
}: {
  gauche: string;
  prix: number;
  pieces: number;
  textePieces: string;
  formatPrix: (euros: number) => string;
  panierOuvert: boolean;
  ouvrirPanier: () => void;
}) {
  const [descendu, setDescendu] = useState(false);

  useEffect(() => {
    const regarde = () => setDescendu(window.scrollY > 120);
    regarde();
    window.addEventListener("scroll", regarde, { passive: true });
    return () => window.removeEventListener("scroll", regarde);
  }, []);

  if (pieces === 0) return null;
  const visible = descendu && !panierOuvert;

  return (
    <div className={`bs-rappel${visible ? "" : " bs-cache"}`} data-testid="rappel-panier">
      <BullePanier
        gauche={gauche}
        droite={textePieces}
        prix={prix}
        pieces={pieces}
        textePieces={textePieces}
        formatPrix={formatPrix}
        onClick={ouvrirPanier}
      />
    </div>
  );
}
