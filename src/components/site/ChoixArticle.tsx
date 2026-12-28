import { TitreProduit } from "./TitreProduit";
import * as Dialogue from "@radix-ui/react-dialog";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { possessif, type CarteCatalogue, type CategoriePublique, type FichePublique, motDe } from "@/lib/catalogue";
import { requeteChoix, requeteFacettesChoix, requeteFiche } from "@/lib/catalogue-requetes";
import { quantiteDansPanier, resteAAjouter, type LignePanier } from "@/lib/panier";
import { PhotoProduit } from "@/components/PhotoProduit";
import { formaterPrix } from "@/lib/produits";

import { useSite } from "./Site";
import { useEcranFixe } from "./useEcranFixe";
import { useClavier } from "@/hooks/use-clavier";

/** Ce que la fenêtre de choix doit proposer. */
export type Choix = {
  categorie: CategoriePublique;
  /** Plusieurs catégories au choix (livraison sous le minimum) ; `categorie` est celle ouverte au départ. */
  categories?: readonly CategoriePublique[];
  /** Ligne d'un pack : seuls ses produits sont proposés. */
  pack?: { id: string; ligne: number };
  /** Taille déjà choisie à l'ouverture ; vide pour toutes. */
  taille: string;
  /** Phrase sous le titre : l'économie du pack ou le remplacement d'un article. */
  rappel: string;
  continuer?: {id:string;objectif:number};
};

/** Feuille depuis le bas : les produits en stock d'une catégorie, sur 2 colonnes, chargés par 12. */
export function ChoixArticle({
  choix,
  panier,
  surFermer,
  surAjout,
  surMessage,
}: {
  choix: Choix | null;
  /** Panier sans l'article à remplacer : sert à savoir ce qu'on peut encore ajouter. */
  panier: readonly LignePanier[];
  surFermer: () => void;
  /** Ajoute l'article dans cette taille ; faux si ce n'est plus possible. */
  surAjout: (fiche: FichePublique, taille: string) => boolean;
  surMessage: (texte: string) => void;
}) {
  const { t, nomCategorie } = useSite();
  // Le dernier choix reste affiché pendant la fermeture.
  const [affiche, setAffiche] = useState(choix);
  const [categorie, setCategorie] = useState(choix?.categorie ?? null);
  if (choix && choix !== affiche) {
    setAffiche(choix);
    setCategorie(choix.categorie);
  }
  const categories = affiche?.categories ?? [];
  const active = categories.find((c) => c.id === categorie?.id) ?? affiche?.categorie;

  return (
    <Dialogue.Root open={choix !== null} onOpenChange={(etat) => (etat ? undefined : surFermer())}>
      <Dialogue.Portal>
        <div className="pn-voile pn-voile-fenetre" style={{ pointerEvents: "auto" }} aria-hidden />
        <Dialogue.Content onOpenAutoFocus={(e) => e.preventDefault()} aria-describedby={undefined} data-testid="choix-article" className="pn-feuille pn-choix">
          {affiche && active ? (
            <Contenu
              key={`${active.id}-${affiche.pack?.id ?? ""}-${affiche.pack?.ligne ?? ""}`}
              choix={{ ...affiche, categorie: active }}
              {...(categories.length > 1
                ? {
                    categories: (
                      <div
                        className="pn-pilules"
                        role="group"
                        aria-label={t("catalogue.categories")}
                        data-testid="categories-choix"
                      >
                        {categories.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            aria-pressed={c.id === active.id}
                            onClick={() => setCategorie(c)}
                          >
                            {nomCategorie(c)}
                          </button>
                        ))}
                      </div>
                    ),
                  }
                : {})}
              panier={panier}
              surAjout={surAjout}
              surMessage={surMessage}
              fermer={t("choix.fermer")}
            />
          ) : null}
        </Dialogue.Content>
      </Dialogue.Portal>
    </Dialogue.Root>
  );
}

function Pilules({
  nom,
  valeurs,
  choisie,
  tout,
  surChoix,
  noms,
}: {
  nom: string;
  noms?:Record<string,string>;
  valeurs: string[];
  choisie: string;
  tout: string;
  surChoix: (valeur: string) => void;
}) {
  const piste = useRef<HTMLDivElement>(null);
  // La taille déjà choisie est amenée à l'écran à l'ouverture.
  useEffect(() => {
    const active = piste.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (piste.current && active) piste.current.scrollLeft = active.offsetLeft - 150;
  }, []);
  return (
    <div ref={piste} className="pn-pilules" role="group" aria-label={nom}>
      {["", ...valeurs].map((valeur) => (
        <button key={valeur} type="button" aria-pressed={valeur === choisie} onClick={() => surChoix(valeur)}>
          {valeur ? noms?.[valeur]??valeur : tout}
        </button>
      ))}
    </div>
  );
}

function Contenu({
  choix,
  categories,
  panier,
  surAjout,
  surMessage,
  fermer,
}: {
  choix: Choix;
  /** Rangée des catégories, quand la fenêtre en propose plusieurs. */
  categories?: ReactNode;
  panier: readonly LignePanier[];
  surAjout: (fiche: FichePublique, taille: string) => boolean;
  surMessage: (texte: string) => void;
  fermer: string;
}) {
  const { t, langue, nomCategorie } = useSite();
  const client = useQueryClient();
  const { categorie } = choix;
  const unique = categorie.typeTaille === "unique";
  const [taille, setTaille] = useState(unique ? "" : choix.taille);
  const [modele, setModele] = useState("");
  const [enCours, setEnCours] = useState<string | null>(null);
  const [aTailler, setATailler] = useState<FichePublique | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  useEcranFixe(true, zone);
  useClavier(true, zone);
  const repere = useRef<HTMLDivElement>(null);

  const base = { cat: categorie.code, ...(choix.pack ? { pack: choix.pack.id, ligne: choix.pack.ligne } : {}) };
  const facettes = useQuery(requeteFacettesChoix(base));
  const liste = useInfiniteQuery(requeteChoix({ ...base, t: taille, m: modele }));
  const produits = liste.data?.pages.flatMap((page) => page.produits) ?? [];
  const total = liste.data?.pages[0]?.total;
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = liste;

  useEffect(() => {
    const element = repere.current;
    if (!element || !hasNextPage) return;
    const observateur = new IntersectionObserver(
      (entrees) => {
        if (entrees.some((e) => e.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
      },
      { root: zone.current, rootMargin: "300px" },
    );
    observateur.observe(element);
    return () => observateur.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, produits.length]);

  const filtrer = (genre: "t" | "m", valeur: string) => {
    if (genre === "t") setTaille(valeur);
    else setModele(valeur);
    if (zone.current) zone.current.scrollTop = 0;
  };

  // Le stock est relu au moment du toucher : rien n'est réservé pour le client.
  const toucher = async (carte: CarteCatalogue) => {
    if (enCours) return;
    setEnCours(carte.id);
    try {
      const fiche = await client.fetchQuery({ ...requeteFiche(carte.reference,langue), staleTime: 0 });
      if (!fiche) {
        surMessage(t("panier.derniere_piece"));
        void liste.refetch();
        return;
      }
      const directe = unique ? (fiche.tailles[0]?.taille ?? "") : taille;
      if (directe) surAjout(fiche, directe);
      else setATailler(fiche);
    } catch {
      surMessage(t("catalogue.erreur"));
    } finally {
      setEnCours(null);
    }
  };

  const mot = possessif(motDe(categorie, langue), langue) || nomCategorie(categorie).toLowerCase();
  const modeles = (facettes.data?.marques??[]).map(m=>m.id);

  return (
    <>
      <div className="pn-feuille-tete">
        <Dialogue.Title>{t("choix.titre", { mot })}</Dialogue.Title>
        <Dialogue.Close className="pn-rond" aria-label={fermer}>
          <X aria-hidden />
        </Dialogue.Close>
      </div>
      {choix.rappel ? <p className="pn-rappel">{choix.rappel}</p> : null}
      {categories}
      {modeles.length > 0 ? (
        <Pilules
          nom={t("filtres.marques")}
          noms={Object.fromEntries((facettes.data?.marques??[]).map(m=>[m.id,m.nom]))}
          valeurs={modeles}
          choisie={modele}
          tout={t("choix.tous")}
          surChoix={(valeur) => filtrer("m", valeur)}
        />
      ) : null}
      {unique ? null : (
        <Pilules
          nom={t(categorie.typeTaille === "pointures" ? "filtres.pointures" : "filtres.tailles")}
          valeurs={categorie.tailles}
          choisie={taille}
          tout={t("choix.toutes")}
          surChoix={(valeur) => filtrer("t", valeur)}
        />
      )}
      <div ref={zone} className="pn-grille">
        <p className="pn-nbres" aria-live="polite" data-testid="nombre-choix">
          {total === undefined
            ? t("catalogue.chargement")
            : total === 0
              ? t("choix.rien")
              : taille
                ? t("choix.nombre_taille", { n: total, taille })
                : t("choix.nombre", { n: total })}
        </p>
        <ul>
          {produits.map((produit, rang) => (
            <li key={produit.id} className="min-w-0">
              <button
                type="button"
                className="pn-sugg"
                data-testid="carte-choix"
                disabled={enCours !== null}
                onClick={() => void toucher(produit)}
                aria-label={t("choix.ajouter", { nom: produit.nom, prix: formaterPrix(produit.prixCentimes) })}
              >
                <PhotoProduit photo={produit.photo} className="pn-sugg-photo"
                  iconeClassName="size-7" videClassName="text-border"
                  sizes="(min-width: 900px) 240px, 50vw"
                  {...(rang < 4 ? {} : { loading: "lazy" as const })}>
                  {produit.derniere ? <span className="pn-badge">{t("catalogue.derniere")}</span> : null}
                  <span className="pn-plus" aria-hidden>
                    <Plus />
                  </span>
                </PhotoProduit>
                <TitreProduit nom={produit.nom} balise="strong"/>
                <span className="pn-sugg-prix">{formaterPrix(produit.prixCentimes)}</span>
              </button>
            </li>
          ))}
        </ul>
        {hasNextPage ? <div ref={repere} style={{ height: 1 }} /> : null}
      </div>

      <Dialogue.Root open={aTailler !== null} onOpenChange={(etat) => (etat ? undefined : setATailler(null))}>
        <Dialogue.Portal>
          <div className="pn-voile dessus" style={{ pointerEvents: "auto" }} aria-hidden />
          <Dialogue.Content onOpenAutoFocus={(e) => e.preventDefault()} aria-describedby={undefined} data-testid="choix-taille" className="pn-feuille dessus">
            {aTailler ? (
              <>
                <div className="pn-feuille-tete">
                  <Dialogue.Title>
                    {aTailler.nom} · {formaterPrix(aTailler.prixCentimes)}
                  </Dialogue.Title>
                  <Dialogue.Close className="pn-rond" aria-label={fermer}>
                    <X aria-hidden />
                  </Dialogue.Close>
                </div>
                <div className="pn-tailles" role="group" aria-label={t("choix.taille_titre")}>
                  {aTailler.tailles.map((x) => {
                    const reste = resteAAjouter(x.disponible, quantiteDansPanier([...panier], aTailler.id, x.taille));
                    return (
                      <button
                        key={x.taille}
                        type="button"
                        disabled={reste < 1}
                        {...(reste < 1 ? { "aria-label": t("fiche.epuisee", { taille: x.taille }) } : {})}
                        onClick={() => {
                          const fiche = aTailler;
                          setATailler(null);
                          surAjout(fiche, x.taille);
                        }}
                      >
                        {x.taille}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : null}
          </Dialogue.Content>
        </Dialogue.Portal>
      </Dialogue.Root>
    </>
  );
}
