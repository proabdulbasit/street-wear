import * as Dialogue from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  compterAvecFacettes,
  motPourNombre,
  type CategoriePublique,
  type Facettes,
} from "@/lib/catalogue";
import { cn } from "@/lib/utils";

import { useSite } from "./Site";
import { useEcranFixe } from "./useEcranFixe";
import { useClavier } from "@/hooks/use-clavier";

function Choix({ nom, actif, surClic }: { nom: string; actif: boolean; surClic: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={surClic}
      className={cn(
        "inline-flex min-h-11 max-w-full min-w-12 items-center justify-center rounded-full border px-4 py-2 text-sm font-semibold whitespace-normal [overflow-wrap:anywhere] transition-colors",
        actif
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground",
      )}
    >
      <span className="min-w-0">{nom}</span>
    </button>
  );
}

function basculer(liste: string[], valeur: string): string[] {
  return liste.includes(valeur) ? liste.filter((v) => v !== valeur) : [...liste, valeur];
}

export function FeuilleFiltres({
  ouverte,
  surFermer,
  categorie,
  facettes,
  tailles,
  modeles,
  surValider,
}: {
  ouverte: boolean;
  surFermer: () => void;
  categorie: CategoriePublique;
  facettes: Facettes;
  tailles: string[];
  modeles: string[];
  surValider: (tailles: string[], modeles: string[]) => void;
}) {
  const { t, langue } = useSite();
  const [choixTailles, setChoixTailles] = useState(tailles);
  const [choixModeles, setChoixModeles] = useState(modeles);
  const zone = useRef<HTMLDivElement>(null);
  useEcranFixe(ouverte, zone);
  useClavier(ouverte, zone);

  // À chaque ouverture, la feuille repart des filtres en place.
  useEffect(() => {
    if (ouverte) {
      setChoixTailles(tailles);
      setChoixModeles(modeles);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouverte]);

  const nombre = compterAvecFacettes(facettes, choixTailles, choixModeles);
  const mot = motPourNombre(nombre, categorie, langue, {
    un: t("catalogue.article"),
    plusieurs: t("catalogue.articles"),
  });
  const choisis = choixTailles.length + choixModeles.length;

  return (
    <Dialogue.Root open={ouverte} onOpenChange={(etat) => (etat ? undefined : surFermer())}>
      <Dialogue.Portal>
        <Dialogue.Overlay className="site-fond fixed inset-0 bg-primary/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialogue.Content
          onOpenAutoFocus={(e) => e.preventDefault()}
          aria-describedby={undefined}
          className="site-panneau fixed inset-x-0 bottom-0 mx-auto flex max-h-[85dvh] w-full max-w-xl flex-col rounded-t-3xl bg-background shadow-2xl duration-300 data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom"
        >
          <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-1">
            <Dialogue.Title className="min-w-0 flex-1 font-display text-xl uppercase [overflow-wrap:anywhere]">{t("filtres.titre")}</Dialogue.Title>
            <Dialogue.Close
              aria-label={t("filtres.fermer")}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-card"
            >
              <X className="size-5" aria-hidden />
            </Dialogue.Close>
          </div>

          <div ref={zone} className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-4 py-4">
            {(facettes.marques??[]).length > 0 ? (
              <section aria-labelledby="filtres-modeles">
                <h3 id="filtres-modeles" className="mb-2.5 text-sm font-bold">
                  {t("filtres.marques")}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {(facettes.marques??[]).map(({id:modele,nom}) => (
                    <Choix
                      key={modele}
                      nom={nom}
                      actif={choixModeles.includes(modele)}
                      surClic={() => setChoixModeles((liste) => basculer(liste, modele))}
                    />
                  ))}
                </div>
              </section>
            ) : null}
            {facettes.tailles.length > 0 ? (
              <section aria-labelledby="filtres-tailles">
                <h3 id="filtres-tailles" className="mb-2.5 text-sm font-bold">
                  {t(categorie.typeTaille === "pointures" ? "filtres.pointures" : "filtres.tailles")}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {facettes.tailles.map((taille) => (
                    <Choix
                      key={taille}
                      nom={taille}
                      actif={choixTailles.includes(taille)}
                      surClic={() => setChoixTailles((liste) => basculer(liste, taille))}
                    />
                  ))}
                </div>
              </section>
            ) : null}

          </div>

          <div className="flex flex-col gap-1 border-t bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              disabled={nombre === 0}
              onClick={() => surValider(choixTailles, choixModeles)}
              className="inline-flex min-h-13 w-full items-center justify-center rounded-full bg-primary px-6 py-2 text-base font-bold whitespace-normal [overflow-wrap:anywhere] text-primary-foreground disabled:bg-border disabled:text-muted-foreground"
            >
              {nombre === 0 ? t("filtres.aucun") : t("filtres.voir", { n: nombre, mot })}
            </button>
            {choisis > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setChoixTailles([]);
                  setChoixModeles([]);
                }}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-full text-sm font-semibold underline underline-offset-4"
              >
                {t("filtres.effacer")}
              </button>
            ) : null}
          </div>
        </Dialogue.Content>
      </Dialogue.Portal>
    </Dialogue.Root>
  );
}

/** Petites pastilles des filtres en place, chacune avec sa croix. */
export function PastillesFiltres({
  tailles,
  modeles,
  surRetirer,
  marques = [],
}: {
  tailles: string[];
  modeles: string[];
  marques?: {id:string;nom:string}[];
  surRetirer: (genre: "t" | "m", valeur: string) => void;
}) {
  const { t } = useSite();
  if (tailles.length + modeles.length === 0) return null;
  const nomMarque=(id:string)=>marques.find(m=>m.id===id)?.nom??id;
  const pastilles = [
    ...tailles.map((valeur) => ({ genre: "t" as const, valeur })),
    ...modeles.map((valeur) => ({ genre: "m" as const, valeur })),
  ];
  return (
    <ul className="mb-1 flex flex-wrap gap-x-1.5">
      {pastilles.map(({ genre, valeur }) => (
        <li key={`${genre}-${valeur}`}>
          <button
            type="button"
            onClick={() => surRetirer(genre, valeur)}
            aria-label={t("filtres.retirer", { nom: genre==="m"?nomMarque(valeur):valeur })}
            className="group inline-flex h-11 items-center"
          >
            <span className="inline-flex h-8 items-center gap-1 rounded-full bg-primary pr-2 pl-3 text-xs font-semibold text-primary-foreground">
              {genre==="m"?nomMarque(valeur):valeur}
              <X className="size-3.5 text-accent" aria-hidden />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
