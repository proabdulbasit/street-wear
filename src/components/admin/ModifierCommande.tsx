import {prixPanel} from "./langue-panel";
import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Minus, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { chargerProduits, type Categorie, type LigneProduit } from "@/components/admin/donnees";
import {
  CLE_A_VALIDER,
  CLE_COMMANDES,
  cleStock,
  type DetailCommande,
} from "@/components/admin/donnees-commandes";
import { ListeManques } from "@/components/admin/FicheCommande";
import { Vignette } from "@/components/admin/Vignette";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { recalculerCommande, type ManqueStock } from "@/lib/commandes-admin";
import { modifierLaCommande } from "@/lib/commandes-admin.functions";
import { MAX_LIGNES_PANIER, MAX_PAR_LIGNE } from "@/lib/panier";


type Ligne = {
  cle: string;
  /** Article déjà dans la commande ; null pour un article ajouté. */
  ligneId: string | null;
  produitId: string | null;
  categorieId: string | null;
  nom: string;
  reference: string;
  photo: string | null;
  prixCentimes: number;
  taille: string;
  quantite: number;
  /** Tailles proposées par la catégorie ; une seule si le produit n'existe plus. */
  tailles: string[];
};

function empreinte(lignes: Ligne[]): string {
  return lignes.map((l) => `${l.ligneId ?? l.produitId}:${l.taille}:${l.quantite}`).join("|");
}

export function ModifierCommande({
  commande,
  categories,
  onFini,
}: {
  commande: DetailCommande;
  categories: Categorie[];
  onFini: () => void;
}) {
useLanguePanel();

  const queryClient = useQueryClient();
  const modifier = useServerFn(modifierLaCommande);
  const depart = useMemo<Ligne[]>(
    () =>
      commande.articles.map((a) => {
        const categorieId =
          (a.produitId ? commande.categories[a.produitId] : undefined) ??
          categories.find((c) => c.prefixe === a.reference.split("-")[0])?.id ??
          null;
        const propres = a.produitId ? commande.taillesProduits[a.produitId] : undefined;
        const base = propres?.length ? propres : (categories.find((c) => c.id === categorieId)?.tailles ?? []);
        const tailles = a.produitId ? [...new Set([...base, a.taille])] : [a.taille];
        return {
          cle: a.id,
          ligneId: a.id,
          produitId: a.produitId,
          categorieId,
          nom: a.nom,
          reference: a.reference,
          photo: a.photo,
          prixCentimes: a.prixCentimes,
          taille: a.taille,
          quantite: a.quantite,
          tailles: tailles.includes(a.taille) ? tailles : [a.taille, ...tailles],
        };
      }),
    [commande, categories],
  );
  const [lignes, setLignes] = useState<Ligne[]>(depart);
  const [stocks, setStocks] = useState<Record<string, number>>(commande.stocks);
  const [ajout, setAjout] = useState(false);
  const [manques, setManques] = useState<ManqueStock[]>([]);
  /** Total recalculé par le serveur s'il diffère de l'estimation affichée. */
  const [corrige, setCorrige] = useState<number | null>(null);
  /** Un seul envoi à la fois, même si deux touchers arrivent avant que l'écran ne se mette à jour. */
  const enVol = useRef(false);

  // Les tailles arrivent avec les catégories : les lignes de départ sont reprises une fois chargées.
  useEffect(() => {
    setLignes((avant) => (empreinte(avant) === empreinte(depart) ? depart : avant));
  }, [depart]);

  const calcul = recalculerCommande(lignes, commande.regles, commande.codeRegle);
  const nouveauTotal = corrige ?? calcul.totalCentimes;
  const change = empreinte(lignes) !== empreinte(depart);
  const validee = commande.statut === "validee";

  /** Ce qu'on peut encore prendre d'une taille : le stock, plus ce que la commande validée a déjà retiré. */
  function disponible(produitId: string | null, taille: string): number | null {
    if (!produitId) return null;
    const deja = validee
      ? commande.articles
          .filter((a) => a.produitId === produitId && a.taille === taille)
          .reduce((somme, a) => somme + a.quantite, 0)
      : 0;
    return (stocks[cleStock(produitId, taille)] ?? 0) + deja;
  }

  function changerLignes(suite: (avant: Ligne[]) => Ligne[]) {
    setCorrige(null);
    setManques([]);
    setLignes(suite);
  }

  function ajouter(produit: LigneProduit, taille: string) {
    setStocks((avant) => {
      const suite = { ...avant };
      for (const [t, q] of Object.entries(produit.stocks)) suite[cleStock(produit.id, t)] = q;
      return suite;
    });
    changerLignes((avant) => {
      const meme = avant.find((l) => l.produitId === produit.id && l.taille === taille);
      if (meme) {
        return avant.map((l) =>
          l === meme ? { ...l, quantite: Math.min(MAX_PAR_LIGNE, l.quantite + 1) } : l,
        );
      }
      if (avant.length >= MAX_LIGNES_PANIER) return avant;
      // Un produit déjà dans la commande garde le prix de la commande.
      const prix =
        avant.find((l) => l.produitId === produit.id)?.prixCentimes ?? produit.prix_centimes;
      return [
        ...avant,
        {
          cle: `ajout-${produit.id}-${taille}`,
          ligneId: null,
          produitId: produit.id,
          categorieId: produit.categorie_id,
          nom: produit.nom,
          reference: produit.reference,
          photo: produit.photo,
          prixCentimes: prix,
          taille,
          quantite: 1,
          tailles: produit.tailles.length ? produit.tailles : [taille],
        },
      ];
    });
    setAjout(false);
  }

  const enregistrement = useMutation({
    mutationFn: () =>
      modifier({
        data: {
          id: commande.id,
          version: commande.version,
          lignes: lignes.map((l) => ({
            ligneId: l.ligneId,
            produitId: l.ligneId === null ? l.produitId : null,
            taille: l.taille,
            quantite: l.quantite,
          })),
          totalCentimes: nouveauTotal,
        },
      }),
    onSuccess: async (reponse) => {
      const relire = () =>
        Promise.all([
          queryClient.invalidateQueries({ queryKey: CLE_COMMANDES }),
          queryClient.invalidateQueries({ queryKey: CLE_A_VALIDER }),
        ]);
      if (reponse.etat === "ok") {
        toast.success(validee ? traduirePanel("Commande modifiée. Le stock a suivi.") : traduirePanel("Commande modifiée."));
        await relire();
        onFini();
      } else if (reponse.etat === "total") {
        setCorrige(reponse.totalCentimes);
        toast.info(
          traduirePanel(`Le serveur a recalculé le total : ${prixPanel(reponse.totalCentimes)}. Touche encore « Enregistrer » pour confirmer.`),
        );
      } else if (reponse.etat === "stock") {
        setManques(reponse.manques);
        toast.error(traduirePanel("Stock insuffisant : rien n'a été enregistré."));
      } else if (reponse.etat === "conflit") {
        toast.error(traduirePanel("La commande a changé entre-temps. Elle est relue : refais ta modification."));
        await relire();
      } else if (reponse.etat === "interdit") {
        toast.error(traduirePanel("Ton compte n'a pas le droit de faire ça."));
      } else {
        toast.error(traduirePanel("Cette commande ne peut plus être modifiée."));
        await relire();
        onFini();
      }
    },
    onError: () =>
      toast.error(traduirePanel("L'enregistrement n'a pas abouti. Vérifie ta connexion et réessaie.")),
    onSettled: () => {
      enVol.current = false;
    },
  });

  const rond =
    "inline-flex size-11 items-center justify-center rounded-full border border-border bg-card disabled:opacity-40";

  return (
    <section aria-labelledby="titre-modifier" className="space-y-3">
      <h1 id="titre-modifier" className="font-display text-2xl">
        
        {traduirePanel("Modifier la commande #")}{commande.numero}
      </h1>
      <p className="text-base text-muted-foreground">
        {validee
          ? traduirePanel("Commande validée : le stock suivra la différence à l'enregistrement.")
          : traduirePanel("Commande à valider : le stock ne bouge pas avant la validation.")}{" "}
        
        {traduirePanel("Les articles déjà présents gardent leur prix.")}
      </p>

      {manques.length > 0 && (
        <div role="alert" className="rounded-3xl border-2 border-destructive bg-card p-4">
          <p className="text-lg font-semibold text-destructive">
            
            {traduirePanel("Stock insuffisant : rien n'a été enregistré")}
          </p>
          <ListeManques manques={manques} />
        </div>
      )}

      <ul className="space-y-3" aria-label={traduirePanel("Articles à modifier")}>
        {lignes.map((ligne) => {
          const dispo = disponible(ligne.produitId, ligne.taille);
          const manque = dispo !== null && ligne.quantite > dispo;
          return (
            <li key={ligne.cle} data-testid="ligne-modifier" className="rounded-3xl bg-card p-4">
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
                <Vignette photo={ligne.photo} classes="size-14 rounded-2xl" />
                <div className="min-w-0">
                  <p className="break-words font-semibold">{ligne.nom}</p>
                  <p className="text-sm text-muted-foreground">
                    {ligne.reference} · {prixPanel(ligne.prixCentimes)}
                    {ligne.ligneId === null && traduirePanel(" · ajouté")}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={traduirePanel(`Retirer ${ligne.nom}`)}
                  disabled={lignes.length === 1}
                  onClick={() => changerLignes((avant) => avant.filter((l) => l.cle !== ligne.cle))}
                  className={rond}
                >
                  <Trash2 className="size-5" aria-hidden="true" />
                </button>
              </div>

              {ligne.tailles.length > 1 && (
                <div
                  className="mt-3 flex flex-wrap gap-2"
                  role="group"
                  aria-label={traduirePanel(`Taille de ${ligne.nom}`)}
                >
                  {ligne.tailles.map((taille) => {
                    const choisie = taille === ligne.taille;
                    const prise = lignes.some(
                      (l) =>
                        l.cle !== ligne.cle &&
                        l.produitId === ligne.produitId &&
                        l.taille === taille,
                    );
                    const reste = disponible(ligne.produitId, taille) ?? 0;
                    return (
                      <button
                        key={taille}
                        type="button"
                        aria-pressed={choisie}
                        disabled={prise}
                        onClick={() =>
                          changerLignes((avant) =>
                            avant.map((l) => (l.cle === ligne.cle ? { ...l, taille } : l)),
                          )
                        }
                        className={`flex h-12 min-w-14 flex-col items-center justify-center rounded-2xl border px-2 text-sm font-semibold disabled:opacity-40 ${
                          choisie
                            ? "border-foreground bg-primary text-primary-foreground"
                            : "border-border bg-card"
                        }`}
                      >
                        {taille}
                        <span
                          className={`text-[11px] font-normal ${reste === 0 && !choisie ? "text-destructive" : ""}`}
                        >
                          <span className="sr-only">{traduirePanel(", stock")} </span>
                          {reste}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <p
                  data-testid="stock-ligne"
                  className={`min-w-0 text-sm ${manque ? "font-semibold text-destructive" : "text-muted-foreground"}`}
                >
                  {dispo === null
                    ? traduirePanel("Produit supprimé du catalogue.")
                    : manque
                      ? traduirePanel(`Stock : ${dispo} — insuffisant`)
                      : traduirePanel(`Stock : ${dispo}`)}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={traduirePanel(`Moins de ${ligne.nom}`)}
                    disabled={ligne.quantite <= 1}
                    onClick={() =>
                      changerLignes((avant) =>
                        avant.map((l) =>
                          l.cle === ligne.cle ? { ...l, quantite: l.quantite - 1 } : l,
                        ),
                      )
                    }
                    className={rond}
                  >
                    <Minus className="size-5" aria-hidden="true" />
                  </button>
                  <span className="w-8 text-center text-lg font-semibold" aria-live="polite">
                    <span className="sr-only">{traduirePanel("Quantité")} </span>
                    {ligne.quantite}
                  </span>
                  <button
                    type="button"
                    aria-label={traduirePanel(`Plus de ${ligne.nom}`)}
                    disabled={ligne.quantite >= MAX_PAR_LIGNE}
                    onClick={() =>
                      changerLignes((avant) =>
                        avant.map((l) =>
                          l.cle === ligne.cle ? { ...l, quantite: l.quantite + 1 } : l,
                        ),
                      )
                    }
                    className={rond}
                  >
                    <Plus className="size-5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {lignes.length === 1 && (
        <p className="text-sm text-muted-foreground">
          
          {traduirePanel("Une commande garde au moins un article. Pour tout retirer, refuse ou annule la commande.")}
        </p>
      )}

      <button
        type="button"
        onClick={() => setAjout(true)}
        disabled={lignes.length >= MAX_LIGNES_PANIER}
        className="inline-flex min-h-12 h-auto w-full items-center justify-center gap-2 rounded-full border border-border bg-card text-base font-semibold whitespace-normal break-words"
      >
        <Plus className="size-5" aria-hidden="true" />
        
        {traduirePanel("Ajouter un article")}
      </button>

      <dl className="space-y-1 rounded-3xl bg-card p-4 text-base">
        <div className="flex justify-between gap-3 text-muted-foreground">
          <dt>{traduirePanel("Sous-total")}</dt>
          <dd>{prixPanel(calcul.sousTotalCentimes)}</dd>
        </div>
        {calcul.packs.map((pack) => (
          <div key={pack.id} className="flex justify-between gap-3">
            <dt className="min-w-0 break-words">
              
              {traduirePanel("Pack")} {pack.nom}
              {pack.fois > 1 ? ` × ${pack.fois}` : ""}
            </dt>
            <dd className="shrink-0">− {prixPanel(pack.remiseCentimes)}</dd>
          </div>
        ))}
        {commande.codeRegle && calcul.remiseCodeCentimes > 0 && (
          <div className="flex justify-between gap-3">
            <dt className="min-w-0 break-words">{traduirePanel("Code promo")} {commande.codeRegle.code}</dt>
            <dd className="shrink-0">− {prixPanel(calcul.remiseCodeCentimes)}</dd>
          </div>
        )}
      </dl>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-3xl space-y-2 px-4 py-3">
          <div className="grid grid-cols-2 gap-3 text-base">
            <p>
              <span className="block text-sm text-muted-foreground">{traduirePanel("Ancien total")}</span>
              <span data-testid="ancien-total" className="font-semibold">
                {prixPanel(commande.totalCentimes)}
              </span>
            </p>
            <p className="text-right">
              <span className="block text-sm text-muted-foreground">{traduirePanel("Nouveau total")}</span>
              <span data-testid="nouveau-total" className="text-lg font-semibold">
                {prixPanel(nouveauTotal)}
              </span>
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={enregistrement.isPending}
              onClick={onFini}
              className="min-h-12 h-auto rounded-full border border-border bg-card text-base font-semibold disabled:opacity-50 whitespace-normal break-words"
            >
              
              {traduirePanel("Ne rien changer")}
            </button>
            <button
              type="button"
              disabled={!change || enregistrement.isPending}
              onClick={() => {
                if (enregistrement.isPending || enVol.current) return;
                enVol.current = true;
                enregistrement.mutate();
              }}
              className="min-h-12 h-auto rounded-full bg-accent text-base font-semibold text-accent-foreground ring-1 ring-foreground disabled:opacity-50 whitespace-normal break-words"
            >
              {enregistrement.isPending ? traduirePanel("En cours…") : traduirePanel("Enregistrer")}
            </button>
          </div>
        </div>
      </div>
      <div className="h-24" aria-hidden="true" />

      <AjoutArticle
        ouvert={ajout}
        categories={categories}
        onFermer={() => setAjout(false)}
        onChoisir={ajouter}
      />
    </section>
  );
}

function AjoutArticle({
  ouvert,
  categories,
  onFermer,
  onChoisir,
}: {
  ouvert: boolean;
  categories: Categorie[];
  onFermer: () => void;
  onChoisir: (produit: LigneProduit, taille: string) => void;
}) {
useLanguePanel();

  const [saisie, setSaisie] = useState("");
  const [mots, setMots] = useState("");
  const [choisi, setChoisi] = useState<LigneProduit | null>(null);
  useEffect(() => {
    const minuterie = window.setTimeout(() => setMots(saisie.trim()), 300);
    return () => window.clearTimeout(minuterie);
  }, [saisie]);
  useEffect(() => {
    if (!ouvert) {
      setChoisi(null);
      setSaisie("");
    }
  }, [ouvert]);
  const produits = useQuery({
    queryKey: ["admin", "produits", {}, mots],
    queryFn: () => chargerProduits({}, mots, 0),
    enabled: ouvert,
  });
  const tailles = choisi
    ? (choisi.tailles.length > 0 ? choisi.tailles : Object.keys(choisi.stocks))
    : [];

  return (
    <Dialog open={ouvert} onOpenChange={(etat) => !etat && onFermer()}>
      <DialogContent className="max-h-[85svh] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-3xl sm:max-w-md [&>button:last-child]:right-2 [&>button:last-child]:top-2 [&>button:last-child]:flex [&>button:last-child]:size-11 [&>button:last-child]:items-center [&>button:last-child]:justify-center">
        <DialogHeader>
          <DialogTitle className="pr-10 text-left font-display text-xl">
            {choisi ? choisi.nom : traduirePanel("Ajouter un article")}
          </DialogTitle>
          <DialogDescription className="text-left text-base">
            {choisi
              ? traduirePanel("Choisis la taille. Le stock de chaque taille est indiqué.")
              : traduirePanel("Il entre au prix du moment.")}
          </DialogDescription>
        </DialogHeader>
        {choisi ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label={traduirePanel("Tailles")}>
              {tailles.map((taille) => (
                <button
                  key={taille}
                  type="button"
                  onClick={() => onChoisir(choisi, taille)}
                  className="flex min-h-12 h-auto min-w-14 flex-col items-center justify-center rounded-2xl border border-border bg-card px-2 text-sm font-semibold whitespace-normal break-words"
                >
                  {taille === "UNIQUE" ? traduirePanel("Ajouter") : taille}
                  <span
                    className={`text-[11px] font-normal ${(choisi.stocks[taille] ?? 0) === 0 ? "text-destructive" : ""}`}
                  >
                    <span className="sr-only">, </span>{traduirePanel("stock")} {choisi.stocks[taille] ?? 0}
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setChoisi(null)}
              className="min-h-12 h-auto w-full rounded-full border border-border bg-card text-base font-semibold whitespace-normal break-words"
            >
              
              {traduirePanel("Choisir un autre article")}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label={traduirePanel("Chercher un produit par nom ou référence")}
                placeholder={traduirePanel("Nom ou référence")}
                maxLength={60}
                value={saisie}
                onChange={(e) => setSaisie(e.target.value)}
                className="h-12 rounded-full bg-card pl-12 text-base md:text-base"
              />
            </div>
            {produits.isPending ? (
              <p role="status" className="text-muted-foreground">
                
                {traduirePanel("Chargement…")}
              </p>
            ) : produits.isError ? (
              <p role="alert" className="text-destructive">
                
                {traduirePanel("Les produits n'ont pas pu être chargés.")}
              </p>
            ) : produits.data.length === 0 ? (
              <p className="text-muted-foreground">{traduirePanel("Aucun produit ne correspond.")}</p>
            ) : (
              <ul className="space-y-2" aria-label={traduirePanel("Produits")}>
                {produits.data.map((produit) => (
                  <li key={produit.id}>
                    <button
                      type="button"
                      onClick={() => setChoisi(produit)}
                      className="grid min-h-16 w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-2xl border border-border p-2 text-left whitespace-normal break-words"
                    >
                      <Vignette photo={produit.photo} classes="size-12 rounded-xl" />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{produit.nom}</span>
                        <span className="block truncate text-sm text-muted-foreground">
                          {produit.reference} · {prixPanel(produit.prix_centimes)}  {traduirePanel("· stock")}{" "}
                          {produit.stock_total}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
