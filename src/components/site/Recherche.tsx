import * as Dialogue from "@radix-ui/react-dialog";
import { useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { MAX_RESULTATS_RECHERCHE, chercherCatalogue, normaliser, versCarte } from "@/lib/catalogue";
import { requeteCatalogue } from "@/lib/catalogue-requetes";

import { CarteEnAttente, CarteProduit } from "./CarteProduit";
import { GRILLE } from "./Grille";
import { useSite } from "./Site";
import { useEcranFixe } from "./useEcranFixe";
import { useClavier } from "@/hooks/use-clavier";

export function Recherche({ ouverte, surFermer }: { ouverte: boolean; surFermer: () => void }) {
  const { site, t } = useSite();
  const [saisie, setSaisie] = useState("");
  const [recherche, setRecherche] = useState("");
  const zone = useRef<HTMLDivElement>(null);
  useEcranFixe(ouverte, zone);
  useClavier(ouverte, zone);

  // Les résultats suivent la frappe, avec une courte pause pour ne pas recalculer à chaque lettre.
  useEffect(() => {
    const propre = normaliser(saisie).slice(0, 60);
    const attente = window.setTimeout(() => setRecherche(propre), 180);
    return () => window.clearTimeout(attente);
  }, [saisie]);

  useEffect(() => {
    if (!ouverte) {
      setSaisie("");
      setRecherche("");
    }
  }, [ouverte]);

  const { data, isPending } = useQuery({ ...requeteCatalogue, enabled: ouverte });
  const produits = useMemo(
    () =>
      chercherCatalogue(data ?? [], recherche)
        .slice(0, MAX_RESULTATS_RECHERCHE)
        .map((l) => versCarte(l, site.categories)),
    [data, recherche, site.categories],
  );
  const enAttente = normaliser(saisie) !== "" && (recherche === "" || isPending);

  return (
    <Dialogue.Root open={ouverte} onOpenChange={(etat) => (etat ? undefined : surFermer())}>
      <Dialogue.Portal>
        <Dialogue.Overlay className="site-fond fixed inset-0 bg-primary/50" />
        <Dialogue.Content
          onOpenAutoFocus={(e) => e.preventDefault()}
          aria-describedby={undefined}
          className="site-panneau fixed inset-0 flex h-[100dvh] flex-col overflow-hidden bg-background duration-200 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          <Dialogue.Title className="sr-only">{t("recherche.titre")}</Dialogue.Title>
          <div className="site-panneau-tete mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2">
            <div className="relative min-w-0">
              <Search
                className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="search"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                maxLength={60}
                value={saisie}
                onChange={(e) => setSaisie(e.target.value)}
                aria-label={t("recherche.champ")}
                placeholder={t("recherche.champ")}
                className="h-12 w-full min-w-0 appearance-none rounded-full bg-card pr-12 pl-12 text-base outline-hidden placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
              />
              {saisie !== "" ? (
                <button
                  type="button"
                  onClick={() => setSaisie("")}
                  aria-label={t("recherche.effacer")}
                  className="absolute top-0.5 right-0.5 inline-flex size-11 items-center justify-center rounded-full text-muted-foreground"
                >
                  <X className="size-4.5" aria-hidden />
                </button>
              ) : null}
            </div>
            <Dialogue.Close
              aria-label={t("recherche.fermer")}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-card"
            >
              <X className="size-5" aria-hidden />
            </Dialogue.Close>
          </div>

          <div ref={zone} className="min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-live="polite">
            <div className="mx-auto min-h-[calc(100%+2px)] w-full max-w-6xl px-3 pt-2 pb-10">
              {normaliser(saisie) === "" ? (
                <p className="px-2 py-10 text-center text-base text-muted-foreground">{t("recherche.invite")}</p>
              ) : produits.length > 0 ? (
                <ul className={GRILLE}>
                  {produits.map((produit, rang) => (
                    <li key={produit.id} className="min-w-0">
                      <CarteProduit produit={produit} rang={rang} surChoix={surFermer} />
                    </li>
                  ))}
                </ul>
              ) : enAttente ? (
                <div className={GRILLE}>
                  <CarteEnAttente />
                  <CarteEnAttente />
                </div>
              ) : (
                <p className="px-2 py-10 text-center text-base text-muted-foreground">
                  {t("recherche.aucun", { q: saisie.trim() })}
                </p>
              )}
            </div>
          </div>
        </Dialogue.Content>
      </Dialogue.Portal>
    </Dialogue.Root>
  );
}
