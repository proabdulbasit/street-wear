import { keepPreviousData, useInfiniteQuery, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import type { Filtres } from "@/lib/catalogue";
import { requeteListe } from "@/lib/catalogue-requetes";

import { CarteEnAttente, CarteProduit } from "./CarteProduit";
import { useSite } from "./Site";

export const GRILLE =
  "grid grid-cols-2 items-start gap-x-2.5 gap-y-4 md:grid-cols-3 lg:grid-cols-4";

export function Grille({ filtres, surEffacer }: { filtres: Filtres; surEffacer: () => void }) {
  const { t } = useSite();
  const [depart]=useState(filtres);
  const premiere=useSuspenseInfiniteQuery({...requeteListe(depart),staleTime:Infinity,refetchOnMount:false});
  const liste = useInfiniteQuery({...requeteListe(filtres),placeholderData:keepPreviousData});
  const precedents=useRef<NonNullable<typeof liste.data>>(premiere.data);
  if(liste.data&&!liste.isPlaceholderData)precedents.current=liste.data;
  const affichee=liste.data??precedents.current;
  const categorieAffichee=affichee.pages[0]?.categorie??depart.cat;
  const filtree=affichee.pages[0]?.filtree??false;
  const arrivee=useRef({categorie:categorieAffichee,animer:!filtree});
  if(arrivee.current.categorie!==categorieAffichee)arrivee.current={categorie:categorieAffichee,animer:!filtree};
  else if(filtree)arrivee.current.animer=false;
  const produits=affichee.pages.flatMap(page=>page.produits);
  const cadre=useRef<HTMLDivElement>(null);
  const hauteur=useRef(0);
  const encadrer=(contenu:ReactNode)=><div ref={cadre} data-testid="grille-catalogue" style={{minHeight:hauteur.current||undefined}}>{contenu}</div>;
  const intention=useRef<string|null>(null);
  useEffect(()=>{const noter=(e:Event)=>{if(e instanceof CustomEvent)intention.current=String(e.detail);};window.addEventListener("catalogue:categorie",noter);return()=>window.removeEventListener("catalogue:categorie",noter);},[]);
  useEffect(()=>{const demandee=intention.current;intention.current=null;if(demandee!==filtres.cat)return;const barre=document.querySelector<HTMLElement>('[data-testid="barre-categories"]');const e=cadre.current;if(!barre||!e)return;const b=barre.getBoundingClientRect(),r=e.getBoundingClientRect();const top=parseFloat(getComputedStyle(barre).top)||0;if(b.top<=top+1&&r.top<b.bottom-2){const y=Math.max(0,window.scrollY+r.top-b.bottom);if(Math.abs(y-window.scrollY)>1){window.dispatchEvent(new Event("catalogue:ancrer"));window.scrollTo({top:y,behavior:"instant"});}}},[filtres.cat]);
  useEffect(()=>{const e=cadre.current;if(!e)return;const observer=new ResizeObserver(()=>{hauteur.current=Math.max(hauteur.current,e.getBoundingClientRect().height);e.style.minHeight=`${hauteur.current}px`;});observer.observe(e);return()=>observer.disconnect();},[]);
  const repere = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = liste;

  // Charge les 12 suivants un peu avant d'arriver en bas de la liste.
  useEffect(() => {
    const element = repere.current;
    if (!element || !hasNextPage || liste.isPlaceholderData) return;
    const observateur = new IntersectionObserver(
      (entrees) => {
        if (entrees.some((e) => e.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: "600px 0px" },
    );
    observateur.observe(element);
    return () => observateur.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, produits.length, liste.isPlaceholderData]);

  if(liste.isPending&&!precedents.current)return encadrer(<div className={GRILLE}>{Array.from({length:12},(_,i)=><CarteEnAttente key={i}/>)}</div>);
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
      <ul key={categorieAffichee} className={GRILLE}>
        {produits.map((produit, rang) => (
          <li key={produit.id} className="min-w-0 carte-produit" style={{ "--i": Math.min(rang, 5), ...(!arrivee.current.animer ? { animation: "none" } : {}) } as CSSProperties}>
            <CarteProduit produit={produit} rang={rang} />
          </li>
        ))}
        {isFetchingNextPage
          ? [0, 1].map((n) => (
              <li key={`attente-${n}`} className="min-w-0">
                <CarteEnAttente />
              </li>
            ))
          : null}
      </ul>
      {hasNextPage ? <div ref={repere} className="h-px" /> : null}
      {liste.isError&&<button type="button" onClick={()=>void liste.refetch()}>{t("catalogue.reessayer")}</button>}
      <p className="sr-only" role="status">
        {liste.isFetching ? t("catalogue.chargement") : ""}
      </p>
    </>
  );
}
