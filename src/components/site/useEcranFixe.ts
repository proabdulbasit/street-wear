import { useLayoutEffect, type RefObject } from "react";

const pile: symbol[] = [];
let position = 0;
let chemin = "";

/** Fige la page derrière ; la zone conserve son rebond naturel. */
export function useEcranFixe(ouvert: boolean, zone: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    if (!ouvert) return;
    const moi = Symbol();
    const html = document.documentElement;
    const body = document.body;
    if (pile.length === 0) {
      position = window.scrollY;
      chemin = location.pathname;
      body.style.top = `-${position}px`;
      html.classList.add("ecran-fixe");
    }
    pile.push(moi);
    let x = 0;
    let y = 0;
    const debut = (e: TouchEvent) => {
      const doigt = e.touches[0];
      if (!doigt) return;
      x = doigt.clientX;
      y = doigt.clientY;
    };
    const bouge = (e: TouchEvent) => {
      const doigt = e.touches[0];
      if (!doigt || pile[pile.length - 1] !== moi || e.touches.length > 1 || !e.cancelable) return;
      const dx = doigt.clientX - x;
      const dy = doigt.clientY - y;
      if (Math.abs(dx) > Math.abs(dy)) return;
      const z = zone.current;
      const dedans = !!z && z.contains(e.target as Node);
      const defile = !!z && z.scrollHeight > z.clientHeight + 1;
      if (!dedans || !defile) e.preventDefault();
    };
    document.addEventListener("touchstart", debut, { passive: true });
    document.addEventListener("touchmove", bouge, { passive: false });
    return () => {
      document.removeEventListener("touchstart", debut);
      document.removeEventListener("touchmove", bouge);
      pile.splice(pile.indexOf(moi), 1);
      if (pile.length) return;
      html.classList.remove("ecran-fixe");
      body.style.top = "";
      window.scrollTo({ top: location.pathname === chemin ? position : 0, behavior: "instant" });
    };
  }, [ouvert, zone]);
}
