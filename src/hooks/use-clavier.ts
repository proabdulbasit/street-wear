import { useEffect, type RefObject } from "react";

/** Le clavier ajoute de la place au contenu, jamais au panneau ou à sa barre. */
export function useClavier(
  actif: boolean,
  zoneRef: RefObject<HTMLElement | null>,
  barreRef?: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    const vv = window.visualViewport;
    const zone = zoneRef.current;
    if (!actif || !vv || !zone) return;
    const padding = zone.style.paddingBottom;
    const marge = getComputedStyle(zone).paddingBottom;
    const hauteur = zone.style.height;
    let figee = false;
    const figerFenetre = () => {
      // Une petite fenêtre conserve sa taille naturelle avant l'ouverture du clavier.
      if (!figee && zone.hasAttribute("data-clavier-fenetre") && zone.contains(document.activeElement)) {
        zone.style.height = `${zone.getBoundingClientRect().height}px`;
        figee = true;
      }
    };
    const maj = () => {
      if (vv.scale > 1.01) return;
      const cache = document.documentElement.clientHeight - vv.height;
      const clavier = cache > 120 ? cache : 0;
      const barre = barreRef?.current?.offsetHeight ?? 0;
      if (clavier) figerFenetre();
      zone.style.setProperty("--clavier", `${Math.max(0, clavier - barre)}px`);
      zone.style.paddingBottom = `calc(${marge} + var(--clavier, 0px))`;
      if (!clavier && figee) { zone.style.height = hauteur; figee = false; }
      const champ = document.activeElement;
      if (!clavier || !(champ instanceof HTMLElement) || !zone.contains(champ)) return;
      if (!champ.matches("input, textarea, select, [contenteditable='true']")) return;
      const rect = champ.getBoundingClientRect();
      const haut = Math.max(zone.getBoundingClientRect().top, vv.offsetTop) + 20;
      const bas = Math.min(zone.getBoundingClientRect().bottom, vv.offsetTop + vv.height) - 20;
      const trop = rect.bottom > bas ? rect.bottom - bas : rect.top < haut ? rect.top - haut : 0;
      if (trop) zone.scrollBy({ top: trop, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    };
    const focus = () => { figerFenetre(); maj(); };
    maj();
    vv.addEventListener("resize", maj);
    vv.addEventListener("scroll", maj);
    zone.addEventListener("focusin", focus);
    return () => {
      vv.removeEventListener("resize", maj);
      vv.removeEventListener("scroll", maj);
      zone.removeEventListener("focusin", focus);
      zone.style.removeProperty("--clavier");
      zone.style.paddingBottom = padding;
      zone.style.height = hauteur;
    };
  }, [actif, zoneRef, barreRef]);
}