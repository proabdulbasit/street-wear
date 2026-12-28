import {localePanel,anciennetePanel} from "./langue-panel";
import {prixPanel} from "./langue-panel";
import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { TEXTE_SUPPRESSION } from "@/components/admin/Commandes";
import { Confirmer } from "@/components/admin/Confirmer";
import { chargerCategories, sans } from "@/components/admin/donnees";
import {
  CLE_A_VALIDER,
  CLE_COMMANDES,
  chargerCommande,
  cleStock,
  tailleAffichee,
  type DetailCommande,
} from "@/components/admin/donnees-commandes";
import { ModifierCommande } from "@/components/admin/ModifierCommande";
import { Vignette } from "@/components/admin/Vignette";
import {
  NOM_LANGUE,
  NOM_STATUT,
    modifiable,
  type ActionCommande,
  type ManqueStock,
} from "@/lib/commandes-admin";
import { changerStatutCommande, supprimerLesCommandes } from "@/lib/commandes-admin.functions";


const route = getRouteApi("/admin");

const REUSSITE: Record<ActionCommande, string> = {
  valider: "Commande validée. Le stock a baissé.",
  refuser: "Commande refusée. Le stock n'a pas bougé.",
  livrer: "Commande livrée.",
  annuler: "Commande annulée. Le stock est revenu.",
  devalider: "Validation annulée. La commande est de nouveau à valider, le stock est revenu.",
};

const CONFIRMATIONS = {
  refuser: {
    titre: "Refuser cette commande ?",
    texte:
      "Elle passera dans les annulées. Le stock ne bouge pas. Si elle utilisait un code promo, une utilisation est rendue.",
    action: "Refuser",
  },
  annuler: {
    titre: "Annuler cette commande ?",
    texte:
      "Elle passera dans les annulées. Le stock de ses articles revient. Si elle utilisait un code promo, une utilisation est rendue.",
    action: "Annuler la commande",
  },
} as const;

export function ListeManques({ manques }: { manques: ManqueStock[] }) {
useLanguePanel();

  return (
    <ul className="mt-2 space-y-1 text-base">
      {manques.map((m) => (
        <li key={`${m.nom}-${m.taille}`}>
          <strong>{m.nom}</strong>
          {m.taille !== "UNIQUE" && ` · ${m.taille}`}  {traduirePanel(": il en faut")} {m.demande}{traduirePanel(", il en reste")}{" "}
          {m.stock}.
        </li>
      ))}
    </ul>
  );
}

export function FicheCommande({ id }: { id: string }) {
useLanguePanel();

  const recherche = route.useSearch();
  const navigate = route.useNavigate();
  const queryClient = useQueryClient();
  const changer = useServerFn(changerStatutCommande);
  const supprimer = useServerFn(supprimerLesCommandes);
  const [demande, setDemande] = useState<"refuser" | "annuler" | "supprimer" | null>(null);
  const [manques, setManques] = useState<ManqueStock[]>([]);
  /** Vrai pendant les 5 secondes qui suivent « Valider » : le bouton « Annuler » est proposé. */
  const [retourPossible, setRetourPossible] = useState(false);
  const [maintenant, setMaintenant] = useState(() => Date.now());
  /** Un seul envoi à la fois, même si deux touchers arrivent avant que l'écran ne se mette à jour. */
  const enVol = useRef(false);

  const fiche = useQuery({
    queryKey: [...CLE_COMMANDES, "fiche", id],
    queryFn: () => chargerCommande(id),
    refetchInterval: 20_000,
  });
  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: chargerCategories });

  useEffect(() => {
    const minuterie = window.setInterval(() => setMaintenant(Date.now()), 30_000);
    return () => window.clearInterval(minuterie);
  }, []);
  useEffect(() => {
    if (!retourPossible) return;
    const minuterie = window.setTimeout(() => setRetourPossible(false), 5000);
    return () => window.clearTimeout(minuterie);
  }, [retourPossible]);

  const relire = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: CLE_COMMANDES }),
      queryClient.invalidateQueries({ queryKey: CLE_A_VALIDER }),
    ]);
  const fermer = () =>
    void navigate({ to: ".", search: (prev) => sans(prev, "commande", "modifier") });
  const ouvrirModification = () =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, modifier: true }) });

  const statut = useMutation({
    mutationFn: (action: ActionCommande) => changer({ data: { id, action } }),
    onSuccess: async (reponse, action) => {
      setDemande(null);
      setRetourPossible(false);
      if (reponse.etat === "stock") {
        setManques(reponse.manques);
        toast.error(traduirePanel("Stock insuffisant : la commande n'est pas validée."));
        await relire();
        return;
      }
      setManques([]);
      if (reponse.etat === "ok") {
        toast.success(traduirePanel(REUSSITE[action]));
        if (action === "valider") setRetourPossible(true);
      } else if (reponse.etat === "deja") toast.info(traduirePanel("C'était déjà fait."));
      else if (reponse.etat === "tard")
        toast.error(traduirePanel("Trop tard pour revenir en arrière. Utilise « Annuler la commande »."));
      else if (reponse.etat === "interdit") toast.error(traduirePanel("Ton compte n'a pas le droit de faire ça."));
      else if (reponse.etat === "absente") toast.error(traduirePanel("Cette commande n'existe plus."));
      else toast.error(traduirePanel("Ce changement n'est pas possible : la commande a changé entre-temps."));
      await relire();
    },
    onError: () => toast.error(traduirePanel("L'action n'a pas abouti. Vérifie ta connexion et réessaie.")),
    onSettled: () => {
      enVol.current = false;
    },
  });

  const suppression = useMutation({
    mutationFn: () => supprimer({ data: { ids: [id] } }),
    onSuccess: async (reponse) => {
      setDemande(null);
      if (reponse.etat !== "ok" || reponse.nombre === 0) {
        toast.error(
          reponse.etat === "ok"
            ? traduirePanel("Cette commande n'existe plus.")
            : traduirePanel("Ton compte n'a pas le droit de supprimer des commandes."),
        );
        await relire();
        return;
      }
      toast.success(traduirePanel("Commande supprimée."));
      queryClient.removeQueries({ queryKey: [...CLE_COMMANDES, "fiche", id] });
      fermer();
      await relire();
    },
    onError: () => {
      setDemande(null);
      toast.error(traduirePanel("La suppression n'a pas abouti. Vérifie ta connexion et réessaie."));
    },
    onSettled: () => {
      enVol.current = false;
    },
  });

  const occupe = statut.isPending || suppression.isPending;
  function agir(action: ActionCommande) {
    if (occupe || enVol.current) return;
    enVol.current = true;
    statut.mutate(action);
  }

  const retour = (
    <button
      type="button"
      aria-label={traduirePanel("Retour aux commandes")}
      onClick={fermer}
      className="inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-border bg-card"
    >
      <ArrowLeft className="size-5" aria-hidden="true" />
    </button>
  );

  if (fiche.isPending) {
    return (
      <p role="status" className="p-8 text-center text-muted-foreground">
        
        {traduirePanel("Chargement…")}
      </p>
    );
  }
  if (fiche.isError || !fiche.data) {
    return (
      <section className="space-y-4">
        {retour}
        <div className="rounded-3xl bg-card p-6 text-center">
          <p role="alert">
            {fiche.isError
              ? traduirePanel("Cette commande n'a pas pu être chargée.")
              : traduirePanel("Cette commande n'existe plus.")}
          </p>
          {fiche.isError && (
            <button
              type="button"
              onClick={() => void fiche.refetch()}
              className="mt-4 min-h-12 h-auto rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground whitespace-normal break-words"
            >
              
              {traduirePanel("Réessayer")}
            </button>
          )}
        </div>
      </section>
    );
  }

  const c: DetailCommande = fiche.data;
  if (recherche.modifier && modifiable(c.statut)) {
    return (
      <ModifierCommande
        key={c.version}
        commande={c}
        categories={categories.data ?? []}
        onFini={() => void navigate({ to: ".", search: (prev) => sans(prev, "modifier") })}
      />
    );
  }

  const date = new Date(c.creeLe);
  const bouton =
    "h-12 min-w-0 rounded-full px-2 text-base font-semibold disabled:opacity-50 border border-border bg-card";
  const boutonFort =
    "h-12 min-w-0 rounded-full px-2 text-base font-semibold disabled:opacity-50 bg-accent text-accent-foreground ring-1 ring-foreground";

  return (
    <section aria-labelledby="titre-commande" className="space-y-3">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
        {retour}
        <h1 id="titre-commande" className="min-w-0 truncate font-display text-2xl">
          <span className="sr-only">{traduirePanel("Commande")} </span>#{c.numero}
        </h1>
        <span
          data-testid="statut-commande"
          className={`rounded-full px-3 py-1 text-sm font-semibold ${
            c.statut === "a_valider"
              ? "bg-accent text-accent-foreground"
              : c.statut === "refusee" || c.statut === "annulee"
                ? "bg-muted text-muted-foreground"
                : "bg-primary text-primary-foreground"
          }`}
        >
          {traduirePanel((NOM_STATUT[c.statut])??"")}
        </span>
      </div>

      <div className="rounded-3xl bg-card p-4">
        <p className="break-words text-xl font-semibold">{c.prenom}</p>
        <dl className="mt-2 space-y-1 text-base">
          <div className="flex gap-2">
            <dt className="text-muted-foreground">{traduirePanel("Récupération")}</dt>
            <dd className="min-w-0 break-words font-medium">
              {c.mode === "livraison" ? traduirePanel("Livraison") : traduirePanel(`Retrait${c.ville ? ` · ${c.ville}` : ""}`)}
            </dd>
          </div>
          {c.mode === "livraison" && c.codePostal ? <div className="flex gap-2">
            <dt className="text-muted-foreground">{traduirePanel("Code postal :")}</dt>
            <dd className="min-w-0 break-words font-medium">{c.codePostal}</dd>
          </div> : null}
          <div className="flex gap-2">
            <dt className="text-muted-foreground">{traduirePanel("Langue")}</dt>
            <dd className="font-medium">{traduirePanel((NOM_LANGUE[c.langue] ?? c.langue)??"")}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">{traduirePanel("Reçue")}</dt>
            <dd className="font-medium">
              {date.toLocaleDateString(localePanel(), { day: "numeric", month: "short" })}  {traduirePanel("à")}{" "}
              {date.toLocaleTimeString(localePanel(), { hour: "2-digit", minute: "2-digit" })} ·{" "}
              {traduirePanel((anciennetePanel(c.creeLe, maintenant))??"")}
            </dd>
          </div>
        </dl>
        {c.precision !== "" && (
          <div className="mt-3 rounded-2xl bg-muted p-3">
            <p className="text-sm text-muted-foreground">{traduirePanel("Précision du client")}</p>
            <p className="break-words text-base">{c.precision}</p>
          </div>
        )}
        <p className="mt-3 text-sm text-muted-foreground">
          
          {traduirePanel("Le numéro du client n'est pas connu : réponds-lui depuis WhatsApp.")}
        </p>
      </div>

      {manques.length > 0 && c.statut === "a_valider" && (
        <div role="alert" className="rounded-3xl border-2 border-destructive bg-card p-4">
          <p className="text-lg font-semibold text-destructive">
            
            {traduirePanel("Stock insuffisant : validation bloquée")}
          </p>
          <ListeManques manques={manques} />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" className={bouton} onClick={ouvrirModification}>
              
              {traduirePanel("Modifier")}
            </button>
            <button type="button" className={bouton} onClick={() => setDemande("refuser")}>
              
              {traduirePanel("Refuser")}
            </button>
          </div>
        </div>
      )}

      <div className="rounded-3xl bg-card p-4">
        <h2 className="font-display text-lg">{traduirePanel("Articles")}</h2>
        <ul className="divide-y divide-border" aria-label={traduirePanel("Articles de la commande")}>
          {c.articles.map((article) => {
            const taille = tailleAffichee(article, categories.data ?? []);
            const stock = article.produitId
              ? (c.stocks[cleStock(article.produitId, article.taille)] ?? 0)
              : null;
            const demandes = c.articles
              .filter((a) => a.produitId === article.produitId && a.taille === article.taille)
              .reduce((somme, a) => somme + a.quantite, 0);
            const insuffisant = c.statut === "a_valider" && (stock === null || stock < demandes);
            return (
              <li
                key={article.id}
                data-testid="article-commande"
                className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 py-3"
              >
                <Vignette photo={article.photo} classes="size-16 rounded-2xl" />
                <div className="min-w-0">
                  <p className="break-words font-semibold">{article.nom}</p>
                  <p className="text-sm text-muted-foreground">
                    {article.reference}
                    {taille ? traduirePanel(` · Taille ${taille}`) : ""}  {traduirePanel("· Quantité")} {article.quantite}
                  </p>
                  <p className="text-sm">
                    {prixPanel(article.prixCentimes)}
                    {article.quantite > 1 &&
                      ` × ${article.quantite} = ${prixPanel(article.prixCentimes * article.quantite)}`}
                  </p>
                  <p
                    data-testid="stock-article"
                    className={`text-sm ${insuffisant ? "font-semibold text-destructive" : "text-muted-foreground"}`}
                  >
                    {stock === null
                      ? traduirePanel("Produit supprimé du catalogue : plus de stock.")
                      : traduirePanel(`Stock actuel : ${stock}${insuffisant ? " — insuffisant" : ""}`)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <dl className="space-y-2 rounded-3xl bg-card p-4 text-base">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">{traduirePanel("Sous-total")}</dt>
          <dd>{prixPanel(c.sousTotalCentimes)}</dd>
        </div>
        {c.packs.map((pack) => (
          <div key={pack.nom} className="flex justify-between gap-3">
            <dt className="min-w-0 break-words">
              
              {traduirePanel("Pack")} {pack.nom}
              {pack.fois > 1 ? ` × ${pack.fois}` : ""}
            </dt>
            <dd className="shrink-0">− {prixPanel(pack.remiseCentimes)}</dd>
          </div>
        ))}
        {c.code && c.remiseCodeCentimes > 0 && (
          <div className="flex justify-between gap-3">
            <dt className="min-w-0 break-words">{traduirePanel("Code promo")} {c.code}</dt>
            <dd className="shrink-0">− {prixPanel(c.remiseCodeCentimes)}</dd>
          </div>
        )}
        {c.packs.length === 0 && !(c.code && c.remiseCodeCentimes > 0) && (
          <div className="flex justify-between gap-3 text-muted-foreground">
            <dt>{traduirePanel("Pack et code promo")}</dt>
            <dd>{traduirePanel("Aucun")}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3 border-t border-border pt-2 text-xl font-semibold">
          <dt>{traduirePanel("Total")}</dt>
          <dd data-testid="total-commande">{prixPanel(c.totalCentimes)}</dd>
        </div>
      </dl>

      <button
        type="button"
        disabled={occupe}
        onClick={() => setDemande("supprimer")}
        className="min-h-12 h-auto w-full rounded-full border border-destructive bg-card text-base font-semibold text-destructive disabled:opacity-50 whitespace-normal break-words"
      >
        
        {traduirePanel("Supprimer la commande")}
      </button>

      {(c.statut === "a_valider" || c.statut === "validee") && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto max-w-3xl px-4 py-3">
            {c.statut === "validee" && retourPossible ? (
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3" role="status">
                <p className="min-w-0 text-base font-medium">{traduirePanel("Validée. Le stock a baissé.")}</p>
                <button
                  type="button"
                  disabled={occupe}
                  onClick={() => agir("devalider")}
                  className={`${bouton} px-6`}
                >
                  {statut.isPending ? traduirePanel("En cours…") : traduirePanel("Annuler")}
                </button>
              </div>
            ) : c.statut === "a_valider" ? (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={occupe}
                  className={bouton}
                  onClick={() => setDemande("refuser")}
                >
                  
                  {traduirePanel("Refuser")}
                </button>
                <button
                  type="button"
                  disabled={occupe}
                  className={bouton}
                  onClick={ouvrirModification}
                >
                  
                  {traduirePanel("Modifier")}
                </button>
                <button
                  type="button"
                  disabled={occupe}
                  className={boutonFort}
                  onClick={() => agir("valider")}
                >
                  {statut.isPending && statut.variables === "valider" ? traduirePanel("En cours…") : traduirePanel("Valider")}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={occupe}
                  className={bouton}
                  onClick={() => setDemande("annuler")}
                >
                  
                  {traduirePanel("Annuler")}
                </button>
                <button
                  type="button"
                  disabled={occupe}
                  className={bouton}
                  onClick={ouvrirModification}
                >
                  
                  {traduirePanel("Modifier")}
                </button>
                <button
                  type="button"
                  disabled={occupe}
                  className={boutonFort}
                  onClick={() => agir("livrer")}
                >
                  {statut.isPending && statut.variables === "livrer" ? traduirePanel("En cours…") : traduirePanel("Livrée")}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {(demande === "refuser" || demande === "annuler") && (
        <Confirmer
          ouvert
          titre={traduirePanel(CONFIRMATIONS[demande].titre)}
          texte={traduirePanel(CONFIRMATIONS[demande].texte)}
          action={traduirePanel(CONFIRMATIONS[demande].action)}
          enCours={statut.isPending}
          onConfirmer={() => agir(demande)}
          onFermer={() => setDemande(null)}
        />
      )}
      <Confirmer
        ouvert={demande === "supprimer"}
        titre={traduirePanel(`Supprimer la commande #${c.numero} ?`)}
        texte={traduirePanel(TEXTE_SUPPRESSION)}
        action={traduirePanel("Supprimer")}
        enCours={suppression.isPending}
        onConfirmer={() => {
          if (occupe || enVol.current) return;
          enVol.current = true;
          suppression.mutate();
        }}
        onFermer={() => setDemande(null)}
      />
    </section>
  );
}
