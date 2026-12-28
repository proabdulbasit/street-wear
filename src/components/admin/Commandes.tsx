import {anciennetePanel} from "./langue-panel";
import {prixPanel} from "./langue-panel";
import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Confirmer } from "@/components/admin/Confirmer";
import { chargerCategories, compterCommandesAValider, sans } from "@/components/admin/donnees";
import {
  CLE_A_VALIDER,
  CLE_COMMANDES,
  PAGE_COMMANDES,
  chargerCommandes,
  tailleAffichee,
  type CarteCommande,
} from "@/components/admin/donnees-commandes";
import { Vignette } from "@/components/admin/Vignette";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { FILTRES, NOM_STATUT, filtreValide } from "@/lib/commandes-admin";
import { supprimerLesCommandes } from "@/lib/commandes-admin.functions";


const route = getRouteApi("/admin");
const COLONNES = 5;

export const TEXTE_SUPPRESSION =
  "Elle sera effacée définitivement. Impossible de la récupérer. Le stock ne change pas.";
const TEXTE_SUPPRESSIONS =
  "Elles seront effacées définitivement. Impossible de les récupérer. Le stock ne change pas.";

export function Commandes() {
useLanguePanel();

  const recherche = route.useSearch();
  const navigate = route.useNavigate();
  const queryClient = useQueryClient();
  const supprimer = useServerFn(supprimerLesCommandes);
  const filtre = filtreValide(recherche.filtre);
  const mots = recherche.q ?? "";
  const [saisie, setSaisie] = useState(mots);
  /** null : pas en train de choisir ; sinon les commandes cochées. */
  const [cochees, setCochees] = useState<string[] | null>(null);
  const [confirmation, setConfirmation] = useState(false);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  const sentinelle = useRef<HTMLDivElement>(null);
  const enVol = useRef(false);

  // La recherche part 300 ms après la dernière frappe.
  useEffect(() => {
    const minuterie = window.setTimeout(() => {
      const texte = saisie.trim();
      if (texte === mots) return;
      void navigate({
        to: ".",
        replace: true,
        search: (prev) => (texte ? { ...prev, q: texte } : sans(prev, "q")),
      });
    }, 300);
    return () => window.clearTimeout(minuterie);
  }, [saisie, mots, navigate]);

  // L'ancienneté (« il y a 5 min ») avance toute seule.
  useEffect(() => {
    const minuterie = window.setInterval(() => setMaintenant(Date.now()), 30_000);
    return () => window.clearInterval(minuterie);
  }, []);

  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: chargerCategories });
  const { data: aValider = 0 } = useQuery({
    queryKey: CLE_A_VALIDER,
    queryFn: compterCommandesAValider,
    refetchInterval: 20_000,
  });
  const commandes = useInfiniteQuery({
    queryKey: [...CLE_COMMANDES, "liste", filtre, mots],
    queryFn: ({ pageParam }) => chargerCommandes(filtre, mots, pageParam),
    initialPageParam: 0,
    getNextPageParam: (derniere, pages) =>
      derniere.length === PAGE_COMMANDES ? pages.length : undefined,
    // Une nouvelle commande apparaît seule, même si le signal en direct n'arrive pas.
    refetchInterval: 20_000,
  });
  const lignes = commandes.data?.pages.flat() ?? [];
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = commandes;

  useEffect(() => {
    const element = sentinelle.current;
    if (!element || !hasNextPage) return;
    const observateur = new IntersectionObserver(
      (entrees) => {
        if (entrees.some((e) => e.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: "300px" },
    );
    observateur.observe(element);
    return () => observateur.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, lignes.length]);

  const suppression = useMutation({
    mutationFn: (ids: string[]) => supprimer({ data: { ids } }),
    onSuccess: async (reponse) => {
      setConfirmation(false);
      if (reponse.etat !== "ok") {
        toast.error(traduirePanel("Ton compte n'a pas le droit de supprimer des commandes."));
        return;
      }
      if (reponse.nombre === 0) toast.error(traduirePanel("Aucune commande n'a été supprimée."));
      else
        toast.success(
          reponse.nombre === 1 ? traduirePanel("Commande supprimée.") : traduirePanel(`${reponse.nombre} commandes supprimées.`),
        );
      setCochees(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: CLE_COMMANDES }),
        queryClient.invalidateQueries({ queryKey: CLE_A_VALIDER }),
      ]);
    },
    onError: () => {
      setConfirmation(false);
      toast.error(traduirePanel("La suppression n'a pas abouti. Vérifie ta connexion et réessaie."));
    },
    onSettled: () => {
      enVol.current = false;
    },
  });

  const pastille = (actif: boolean) =>
    `inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium ${
      actif
        ? "border-foreground bg-primary text-primary-foreground"
        : "border-border bg-card text-foreground"
    }`;

  function basculer(id: string) {
    setCochees((avant) =>
      avant === null ? avant : avant.includes(id) ? avant.filter((x) => x !== id) : [...avant, id],
    );
  }

  return (
    <section aria-labelledby="titre-commandes">
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h1 id="titre-commandes" className="font-display text-2xl">
          
          {traduirePanel("Commandes")}
        </h1>
        {lignes.length > 0 && (
          <button
            type="button"
            onClick={() => setCochees(cochees === null ? [] : null)}
            className="inline-flex min-h-11 h-auto items-center rounded-full border border-border bg-card px-4 text-sm font-medium whitespace-normal break-words"
          >
            {cochees === null ? traduirePanel("Sélectionner") : traduirePanel("Terminer")}
          </button>
        )}
      </div>

      <div className="relative mt-3">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          aria-label={traduirePanel("Rechercher par numéro, prénom ou produit")}
          placeholder={traduirePanel("Numéro, prénom ou produit")}
          maxLength={60}
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          className="h-12 rounded-full bg-card pl-12 text-base md:text-base"
        />
      </div>

      <div
        className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1"
        role="group"
        aria-label={traduirePanel("Filtres")}
      >
        {FILTRES.map((f) => {
          const actif = mots === "" && filtre === f.cle;
          return (
            <button
              key={f.cle}
              type="button"
              aria-pressed={actif}
              className={pastille(actif)}
              onClick={() => {
                setSaisie("");
                setCochees(null);
                void navigate({
                  to: ".",
                  search: (prev) => {
                    const base = sans(prev, "filtre", "q");
                    return f.cle === "a_valider" ? base : { ...base, filtre: f.cle };
                  },
                });
              }}
            >
              {traduirePanel(f.nom)}
              {f.cle === "a_valider" && aValider > 0 && (
                <span
                  data-testid="nombre-a-valider"
                  className="flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-bold text-accent-foreground"
                >
                  {aValider > 99 ? "99+" : aValider}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {mots !== "" && (
        <p className="mt-3 text-sm text-muted-foreground" role="status">
          
          {traduirePanel("Résultats dans toutes les commandes, quel que soit leur statut.")}
        </p>
      )}

      {commandes.isPending ? (
        <p className="mt-6 text-muted-foreground" role="status">
          
          {traduirePanel("Chargement…")}
        </p>
      ) : commandes.isError ? (
        <div className="mt-6 rounded-3xl bg-card p-6 text-center">
          <p role="alert">{traduirePanel("Les commandes n'ont pas pu être chargées.")}</p>
          <button
            type="button"
            onClick={() => void commandes.refetch()}
            className="mt-4 min-h-12 h-auto rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground whitespace-normal break-words"
          >
            
            {traduirePanel("Réessayer")}
          </button>
        </div>
      ) : lignes.length === 0 ? (
        <p className="mt-6 rounded-3xl bg-card p-6 text-center text-muted-foreground">
          {mots !== ""
            ? traduirePanel("Aucune commande ne correspond.")
            : filtre === "a_valider"
              ? traduirePanel("Aucune commande à valider.")
              : traduirePanel("Aucune commande ici.")}
        </p>
      ) : (
        <ul className="mt-4 space-y-3" aria-label={traduirePanel("Liste des commandes")}>
          {lignes.map((commande) => (
            <Carte
              key={commande.id}
              commande={commande}
              maintenant={maintenant}
              avecStatut={mots !== ""}
              coche={cochees === null ? null : cochees.includes(commande.id)}
              onCocher={() => basculer(commande.id)}
              onOuvrir={() =>
                void navigate({ to: ".", search: (prev) => ({ ...prev, commande: commande.id }) })
              }
              taille={(article) => tailleAffichee(article, categories.data ?? [])}
            />
          ))}
        </ul>
      )}

      <div ref={sentinelle} className="h-4" />
      {hasNextPage && (
        <button
          type="button"
          onClick={() => void fetchNextPage()}
          disabled={isFetchingNextPage}
          className="mt-2 min-h-12 h-auto w-full rounded-full border border-border bg-card text-base font-medium whitespace-normal break-words"
        >
          {isFetchingNextPage ? traduirePanel("Chargement…") : traduirePanel("Afficher plus")}
        </button>
      )}

      {cochees !== null && (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-card">
          <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
            <p className="min-w-0 truncate text-base" role="status">
              {cochees.length === 0
                ? traduirePanel("Coche les commandes à supprimer.")
                : cochees.length === 1
                  ? traduirePanel("1 commande cochée")
                  : traduirePanel(`${cochees.length} commandes cochées`)}
            </p>
            <button
              type="button"
              disabled={cochees.length === 0 || suppression.isPending}
              onClick={() => setConfirmation(true)}
              className="min-h-12 h-auto rounded-full bg-destructive px-5 text-base font-semibold text-destructive-foreground disabled:opacity-40 whitespace-normal break-words"
            >
              
              {traduirePanel("Supprimer")}
            </button>
          </div>
        </div>
      )}
      {cochees !== null && <div className="h-20" aria-hidden="true" />}

      <Confirmer
        ouvert={confirmation}
        titre={
          cochees?.length === 1
            ? traduirePanel("Supprimer cette commande ?")
            : traduirePanel(`Supprimer ${cochees?.length ?? 0} commandes ?`)
        }
        texte={traduirePanel(cochees?.length === 1 ? TEXTE_SUPPRESSION : TEXTE_SUPPRESSIONS)}
        action={traduirePanel("Supprimer")}
        enCours={suppression.isPending}
        onConfirmer={() => {
          if (suppression.isPending || enVol.current || !cochees || cochees.length === 0) return;
          enVol.current = true;
          suppression.mutate(cochees);
        }}
        onFermer={() => setConfirmation(false)}
      />
    </section>
  );
}

function Carte({
  commande,
  maintenant,
  avecStatut,
  coche,
  onCocher,
  onOuvrir,
  taille,
}: {
  commande: CarteCommande;
  maintenant: number;
  avecStatut: boolean;
  /** null : pas de case à cocher. */
  coche: boolean | null;
  onCocher: () => void;
  onOuvrir: () => void;
  taille: (article: { reference: string; taille: string }) => string | null;
}) {
useLanguePanel();

  // Cinq cases au plus : cinq photos, ou quatre photos et le nombre d'articles restants.
  const visibles =
    commande.articles.length <= COLONNES
      ? commande.articles
      : commande.articles.slice(0, COLONNES - 1);
  const reste = commande.articles.length - visibles.length;
  return (
    <li
      data-testid="carte-commande"
      className={`grid items-stretch rounded-3xl bg-card ${coche === null ? "" : "grid-cols-[auto_minmax(0,1fr)]"}`}
    >
      {coche !== null && (
        <label className="flex min-w-12 cursor-pointer items-center justify-center pl-2">
          <Checkbox
            checked={coche}
            onCheckedChange={onCocher}
            aria-label={traduirePanel(`Cocher la commande ${commande.numero} de ${commande.prenom}`)}
            className="size-6"
          />
        </label>
      )}
      <button
        type="button"
        onClick={coche === null ? onOuvrir : onCocher}
        aria-label={traduirePanel(`Commande ${commande.numero} de ${commande.prenom}`)}
        className="min-w-0 rounded-3xl p-4 text-left whitespace-normal break-words"
      >
        <span className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
          <span className="min-w-0 truncate text-lg font-semibold">
            <span className="font-display">#{commande.numero}</span> · {commande.prenom}
          </span>
          <span className="text-lg font-semibold">{prixPanel(commande.totalCentimes)}</span>
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span className="text-foreground">
            {commande.mode === "livraison"
              ? traduirePanel("Livraison")
              : traduirePanel(`Retrait${commande.ville ? ` · ${commande.ville}` : ""}`)}
          </span>
          <span className="rounded-full border border-border px-2 text-xs font-semibold uppercase text-foreground">
            <span className="sr-only">{traduirePanel("Langue du client :")} </span>
            {commande.langue}
          </span>
          <span>{traduirePanel((anciennetePanel(commande.creeLe, maintenant))??"")}</span>
          {avecStatut && (
            <span className="rounded-full bg-muted px-2 text-xs font-semibold text-foreground">
              {traduirePanel((NOM_STATUT[commande.statut])??"")}
            </span>
          )}
        </span>
        <span className="mt-3 grid max-w-[19.5rem] grid-cols-5 gap-2">
          {visibles.map((article) => {
            const t = taille(article);
            return (
              <span key={article.id} className="flex min-w-0 flex-col items-center gap-1">
                <span className="relative block w-full">
                  <Vignette photo={article.photo} classes="aspect-square w-full rounded-2xl" />
                  {article.quantite > 1 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground">
                      ×{article.quantite}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate text-xs font-medium">
                  <span className="sr-only">{article.nom}, </span>
                  {t ?? traduirePanel("Sac")}
                </span>
              </span>
            );
          })}
          {reste > 0 && (
            <span className="flex aspect-square w-full items-center justify-center rounded-2xl bg-muted text-sm font-semibold">
              +{reste}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}
