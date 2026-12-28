import {nomCategorie} from "./langue-panel";
import {prixPanel} from "./langue-panel";
import {GestionMarques} from "./GestionMarques";
import {CompleterMarques} from "./CompleterMarques";
import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, Check, ListChecks, Plus, Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  TAILLE_PAGE,
  changerVisible,
  chargerCategories,
  chargerCompteurs,
  chargerProduits,
  enregistrerOrdre,
  sans,
  type FiltreProduits,
  type LigneProduit,
} from "@/components/admin/donnees";
import { BarreLot } from "@/components/admin/LotProduits";
import { StockRapide } from "@/components/admin/Stock";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PhotoProduit } from "@/components/PhotoProduit";
import {
  etatProduit,
  etatStock,
  
  manquePublication,
  phraseManque,
} from "@/lib/produits";

const route = getRouteApi("/admin");

function message(erreur: unknown): string {
  return traduirePanel(erreur instanceof Error ? erreur.message : "Une erreur est survenue.");
}

/** Stock par taille en petit. Zéro en rouge, stock bas encadré : le chiffre et le cadre le disent aussi. */
function PucesStock({
  tailles,
  stocks,
  seuil,
}: {
  tailles: readonly string[];
  stocks: Record<string, number>;
  seuil: number;
}) {
useLanguePanel();

  return (
    <span className="flex flex-wrap gap-x-2 gap-y-1 font-mono text-xs">
      {tailles.map((taille) => {
        const quantite = stocks[taille] ?? 0;
        const etat = etatStock(quantite, seuil);
        return (
          <span
            key={taille}
            className={
              etat === "epuise"
                ? "font-bold text-destructive"
                : etat === "bas"
                  ? "rounded-sm bg-accent px-1 font-bold text-accent-foreground ring-1 ring-foreground"
                  : "text-muted-foreground"
            }
          >
            {tailles.length === 1 && taille === "UNIQUE" ? traduirePanel("Stock") : taille}·{quantite}
            {etat !== "ok" && (
              <span className="sr-only">{traduirePanel(etat === "epuise" ? " (épuisé)" : " (stock bas)")}</span>
            )}
          </span>
        );
      })}
    </span>
  );
}

export function Produits() {
useLanguePanel();

  const recherche = route.useSearch();
  const navigate = route.useNavigate();
  const queryClient = useQueryClient();
  const [marquesOuvertes,setMarquesOuvertes]=useState(false);
  const [saisie, setSaisie] = useState(recherche.q ?? "");
  const sentinelle = useRef<HTMLDivElement>(null);
  const [stockOuvert, setStockOuvert] = useState<LigneProduit | null>(null);
  // Produits cochés pour une action sur plusieurs à la fois ; null : les cases ne sont pas affichées.
  const [coches, setCoches] = useState<Map<string, LigneProduit> | null>(null);

  const filtre: FiltreProduits = {
    ...(recherche.cat ? { categorie: recherche.cat } : {}),
    ...(recherche.epuises ? { epuises: true } : {}),
    ...(recherche.bientot ? { bientot: true } : {}),
    ...(recherche.caches ? { caches: true } : {}),
  };
  const mots = recherche.q ?? "";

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

  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: chargerCategories });
  const compteurs = useQuery({
    queryKey: ["admin", "produits", "compteurs"],
    queryFn: chargerCompteurs,
  });
  const seuil = compteurs.data?.seuil ?? 1;
  const produits = useInfiniteQuery({
    queryKey: ["admin", "produits", filtre, mots],
    queryFn: ({ pageParam }) => chargerProduits(filtre, mots, pageParam),
    initialPageParam: 0,
    getNextPageParam: (derniere, pages) =>
      derniere.length === TAILLE_PAGE ? pages.length : undefined,
  });
  const lignes = produits.data?.pages.flat() ?? [];
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = produits;

  // Chargement au fur et à mesure : la suite arrive quand on approche du bas de la liste.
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

  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["admin", "produits"] });

  const visibilite = useMutation({
    mutationFn: ({ id, visible }: { id: string; visible: boolean }) => changerVisible(id, visible),
    onSuccess: (_r, { visible }) => {
      toast.success(visible ? traduirePanel("Produit visible sur le site.") : traduirePanel("Produit caché."));
      void rafraichir();
    },
    onError: (e) => toast.error(message(e)),
  });

  const ordre = useMutation({
    mutationFn: (liste: LigneProduit[]) => enregistrerOrdre(liste),
    onSuccess: () => void rafraichir(),
    onError: (e) => toast.error(message(e)),
  });

  function basculer(ligne: LigneProduit, visible: boolean) {
    const manque = manquePublication({
      nom: ligne.nom,
      prixCentimes: ligne.prix_centimes,
      nombrePhotos: ligne.nombre_photos,
    });
    if (visible && manque.length > 0) {
      toast.error(traduirePanel(`« ${ligne.nom} » reste caché : il manque ${traduirePanel(phraseManque(manque))}.`));
      return;
    }
    visibilite.mutate({ id: ligne.id, visible });
  }

  function cocher(ligne: LigneProduit) {
    setCoches((avant) => {
      const suite = new Map(avant ?? []);
      if (suite.has(ligne.id)) suite.delete(ligne.id);
      else suite.set(ligne.id, ligne);
      return suite;
    });
  }
  // Les produits cochés reprennent leurs dernières valeurs lues (prix, photos).
  const parId = new Map(lignes.map((ligne) => [ligne.id, ligne]));
  const choisis = [...(coches?.values() ?? [])].map((ligne) => parId.get(ligne.id) ?? ligne);

  function deplacer(index: number, sens: -1 | 1) {
    const cible = index + sens;
    if (cible < 0 || cible >= lignes.length) return;
    const liste = [...lignes];
    const [ligne] = liste.splice(index, 1);
    if (!ligne) return;
    liste.splice(cible, 0, ligne);
    ordre.mutate(liste);
  }

  // L'ordre d'affichage se règle dans une catégorie, sans recherche ni autre filtre.
  const ordreModifiable =
    Boolean(recherche.cat) &&
    !recherche.epuises &&
    !recherche.bientot &&
    !recherche.caches &&
    mots === "" &&
    coches === null;
  const nombre = (n: number | undefined) =>
    n === undefined ? null : (
      <span className="ml-2 font-mono text-xs opacity-80">
        {n}
        <span className="sr-only"> {traduirePanel("produits")}</span>
      </span>
    );
  const pastille = (actif: boolean) =>
    `relative inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium ${
      actif
        ? "border-foreground bg-primary text-primary-foreground"
        : "border-border bg-card text-foreground"
    }`;

  return (
    <section aria-labelledby="titre-produits">
      <div className="flex items-center justify-between gap-3">
        <h1 id="titre-produits" className="font-display text-2xl">
          
          {traduirePanel("Produits")}
        </h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={coches !== null}
            onClick={() => setCoches((avant) => (avant === null ? new Map() : null))}
            className={`inline-flex h-12 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${coches !== null ? "border-foreground bg-primary text-primary-foreground" : "border-border bg-card"}`}
          >
            <ListChecks className="size-5" aria-hidden="true" />
            
            {traduirePanel("Cocher")}
          </button>
          <button
            type="button"
            aria-label={traduirePanel("Ajouter un produit")}
            onClick={() =>
              void navigate({ to: ".", search: (prev) => ({ ...prev, produit: "nouveau" }) })
            }
            className="inline-flex size-12 items-center justify-center rounded-full bg-accent text-accent-foreground ring-1 ring-foreground"
          >
            <Plus className="size-6" aria-hidden="true" />
          </button>
        </div>
      </div>

      <button type="button" className="mt-3 mr-2 min-h-11 h-auto rounded-full border border-border bg-card px-4 whitespace-normal break-words" aria-expanded={marquesOuvertes} onClick={()=>setMarquesOuvertes(v=>!v)}>{traduirePanel("Marques")}</button>
      {marquesOuvertes&&<GestionMarques/>}
      <button type="button" className="mt-3 min-h-11 h-auto rounded-full border border-border bg-card px-4 whitespace-normal break-words" aria-pressed={Boolean(recherche.identites)} onClick={()=>void navigate({to:".",search:prev=>prev.identites?sans(prev,"identites"):{...prev,identites:true}})}>{traduirePanel("Marque à compléter")}</button>
      {recherche.identites&&<CompleterMarques/>}
      <div className="relative mt-4">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          aria-label={traduirePanel("Rechercher par nom ou référence")}
          placeholder={traduirePanel("Nom ou référence")}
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
        {(categories.data ?? []).map((categorie) => {
          const actif = recherche.cat === categorie.id;
          return (
            <button
              key={categorie.id}
              type="button"
              aria-pressed={actif}
              className={pastille(actif)}
              onClick={() =>
                void navigate({
                  to: ".",
                  search: (prev) => (actif ? sans(prev, "cat") : { ...prev, cat: categorie.id }),
                })
              }
            >
              {nomCategorie(categorie)}
              {nombre(compteurs.data ? (compteurs.data.categories[categorie.id] ?? 0) : undefined)}
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={Boolean(recherche.epuises)}
          className={pastille(Boolean(recherche.epuises))}
          onClick={() =>
            void navigate({
              to: ".",
              search: (prev) => (prev.epuises ? sans(prev, "epuises") : { ...prev, epuises: true }),
            })
          }
        >
          
          {traduirePanel("Épuisés")}
          {nombre(compteurs.data?.epuises)}
        </button>
        <button
          type="button"
          aria-pressed={Boolean(recherche.bientot)}
          className={pastille(Boolean(recherche.bientot))}
          onClick={() =>
            void navigate({
              to: ".",
              search: (prev) => (prev.bientot ? sans(prev, "bientot") : { ...prev, bientot: true }),
            })
          }
        >
          
          {traduirePanel("Bientôt épuisés")}
          {nombre(compteurs.data?.bientot)}
        </button>
        <button
          type="button"
          aria-pressed={Boolean(recherche.caches)}
          className={pastille(Boolean(recherche.caches))}
          onClick={() =>
            void navigate({
              to: ".",
              search: (prev) => (prev.caches ? sans(prev, "caches") : { ...prev, caches: true }),
            })
          }
        >
          
          {traduirePanel("Cachés")}
          {nombre(compteurs.data?.caches)}
        </button>
      </div>
      {!recherche.cat && (
        <p className="mt-2 text-sm text-muted-foreground">
          
          {traduirePanel("Pour changer l'ordre d'affichage, choisis une catégorie seule.")}
        </p>
      )}

      {produits.isPending ? (
        <p className="mt-6 text-muted-foreground" role="status">
          
          {traduirePanel("Chargement…")}
        </p>
      ) : produits.isError ? (
        <p className="mt-6 text-destructive" role="alert">
          {message(produits.error)}
        </p>
      ) : lignes.length === 0 ? (
        <p className="mt-6 rounded-3xl bg-card p-6 text-center text-muted-foreground">
          
          {traduirePanel("Aucun produit ici.")}
        </p>
      ) : (
        <ul className="mt-4 space-y-3" aria-label={traduirePanel("Liste des produits")}>
          {lignes.map((ligne, index) => {
            const categorie = categories.data?.find((c) => c.id === ligne.categorie_id);
            const tailles = ligne.tailles;
            const etat = etatProduit(tailles, ligne.stocks, seuil);
            const coche = coches?.has(ligne.id) ?? false;
            return (
              <li key={ligne.id} className="rounded-3xl bg-card p-3">
                <div
                  className={`grid items-center gap-2 ${coches !== null ? "grid-cols-[auto_minmax(0,1fr)]" : "grid-cols-[minmax(0,1fr)_auto]"}`}
                >
                  {coches !== null && (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={coche}
                      aria-label={traduirePanel(`Cocher ${ligne.nom}`)}
                      onClick={() => cocher(ligne)}
                      className="flex size-11 items-center justify-center"
                    >
                      <span
                        className={`flex size-7 items-center justify-center rounded-lg border-2 border-foreground ${coche ? "bg-primary text-primary-foreground" : "bg-card"}`}
                      >
                        {coche && <Check className="size-5" aria-hidden="true" />}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={traduirePanel(`Ouvrir la fiche : ${ligne.nom}`)}
                    onClick={() =>
                      void navigate({ to: ".", search: (prev) => ({ ...prev, produit: ligne.id }) })
                    }
                    className="grid min-h-16 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl text-left whitespace-normal break-words"
                  >
                    <PhotoProduit photo={ligne.photo} sizes="64px" loading="lazy"
                      className="size-16 shrink-0 rounded-2xl bg-muted" />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{ligne.nom}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {ligne.reference} ·{" "}
                        {ligne.prix_centimes > 0 ? prixPanel(ligne.prix_centimes) : traduirePanel("sans prix")}
                      </span>
                    </span>
                  </button>
                  {/* Cases affichées : la visibilité se change avec les boutons du bas. */}
                  {coches === null && (
                    <span className="flex min-h-11 min-w-11 items-center justify-center">
                      <Switch
                        className="relative after:absolute after:-inset-3 after:content-['']"
                        checked={ligne.visible}
                        disabled={visibilite.isPending}
                        onCheckedChange={(visible) => basculer(ligne, visible)}
                        aria-label={traduirePanel(`Visible sur le site : ${ligne.nom}`)}
                      />
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={traduirePanel(`Modifier le stock : ${ligne.nom}`)}
                  onClick={() => setStockOuvert(ligne)}
                  className="mt-2 grid min-h-11 h-auto w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl border border-border px-3 py-2 text-left whitespace-normal break-words"
                >
                  <span className="min-w-0">
                    {etat !== "ok" && (
                      <span
                        className={`mb-1 block text-xs font-bold ${etat === "epuise" ? "text-destructive" : ""}`}
                      >
                        {etat === "epuise" ? traduirePanel("Épuisé") : traduirePanel("Bientôt épuisé")}
                      </span>
                    )}
                    <PucesStock tailles={tailles} stocks={ligne.stocks} seuil={seuil} />
                  </span>
                  <span className="text-sm font-semibold underline underline-offset-4">{traduirePanel("Stock")}</span>
                </button>
                {ordreModifiable && (
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      disabled={index === 0 || ordre.isPending}
                      onClick={() => deplacer(index, -1)}
                      className="inline-flex min-h-11 h-auto flex-1 items-center justify-center gap-2 rounded-full border border-border text-sm font-medium disabled:opacity-40 whitespace-normal break-words"
                    >
                      <ArrowUp className="size-4" aria-hidden="true" />
                      
                      {traduirePanel("Monter")}<span className="sr-only"> {ligne.nom}</span>
                    </button>
                    <button
                      type="button"
                      disabled={index === lignes.length - 1 || ordre.isPending}
                      onClick={() => deplacer(index, 1)}
                      className="inline-flex min-h-11 h-auto flex-1 items-center justify-center gap-2 rounded-full border border-border text-sm font-medium disabled:opacity-40 whitespace-normal break-words"
                    >
                      <ArrowDown className="size-4" aria-hidden="true" />
                      
                      {traduirePanel("Descendre")}<span className="sr-only"> {ligne.nom}</span>
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div ref={sentinelle} className={coches !== null ? "h-32" : "h-4"} />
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
      {stockOuvert && (
        <StockRapide
          produit={stockOuvert}
          tailles={
            stockOuvert.tailles
          }
          seuil={seuil}
          onFermer={() => setStockOuvert(null)}
        />
      )}
      {coches !== null && (
        <BarreLot
          choisis={choisis}
          onFait={() => {
            setCoches(new Map());
            void rafraichir();
          }}
          onTerminer={() => setCoches(null)}
        />
      )}
    </section>
  );
}
