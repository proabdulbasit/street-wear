import { useEffect, useRef, useState } from "react";
import { useHydrated } from "@tanstack/react-router";
import { createPortal } from "react-dom";
import type { Langue } from "@/lib/catalogue";
import { texteDeSecours } from "@/lib/textes-secours";
import { useSite } from "./Site";

let envoie: (() => void) | null = null;
export const notifAjout = () => envoie?.();

export function BulleAjout({ langue }: { langue: Langue }) {
  const hydrate = useHydrated();
  const { t } = useSite();
  const [notif, setNotif] = useState(0);
  const [sort, setSort] = useState(false);
  const sequence = useRef(0);

  useEffect(() => {
    const afficher = () => { setSort(false); setNotif(++sequence.current); };
    envoie = afficher;
    return () => { if (envoie === afficher) envoie = null; };
  }, []);

  useEffect(() => {
    if (!notif) return;
    const a = setTimeout(() => setSort(true), 1800);
    const b = setTimeout(() => setNotif(0), 2100);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [notif]);

  const cle = "panier.notification_ajout";
  const texte = t(cle);
  return hydrate ? createPortal(
    <div className="ba-zone" role="status" aria-live="polite" aria-atomic="true">
      {notif > 0 && <div key={notif} className={"ba" + (sort ? " ba-sort" : "")}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="12" />
          <path d="M7 12.5l3.5 3.5L17 9" />
        </svg>
        <span>{texte === cle ? texteDeSecours(cle, langue) : texte}</span>
      </div>}
    </div>, document.body,
  ) : null;
}