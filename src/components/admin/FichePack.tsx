import {nomCategorie} from "./langue-panel";
import {prixPanel} from "./langue-panel";
import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { ArrowLeft, Minus, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { sans } from "@/components/admin/donnees";
import {
  enregistrerPack,
  supprimerPack,
  type AccueilAdmin,
  type LignePackAdmin,
} from "@/components/admin/donnees-accueil";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { remiseExemple } from "@/lib/accueil";
import { centimesVersTexte, eurosVersCentimes, } from "@/lib/produits";

const route = getRouteApi("/admin");
const NOM_CONSEILLE = 15;

function message(erreur: unknown): string {
  return traduirePanel(erreur instanceof Error ? erreur.message : "Une erreur est survenue.");
}

/** « 2026-12-24T18:30 » (heure de l'appareil) pour un champ de date, à partir de la date enregistrée. */
function versChamp(date: string | null): string {
  if (!date) return "";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const deux = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}T${deux(d.getHours())}:${deux(d.getMinutes())}`;
}
function versDate(champ: string): string | null {
  if (!champ) return null;
  const d = new Date(champ);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function FichePack({ identifiant, donnees }: { identifiant: string; donnees: AccueilAdmin }) {
useLanguePanel();

  const navigate = route.useNavigate();
  const queryClient = useQueryClient();
  const nouveau = identifiant === "nouveau";
  const depart = donnees.packs.find((p) => p.id === identifiant);
  const categories = donnees.categories.filter((c) => c.actif);

  const [nom, setNom] = useState(depart?.nom ?? "");
  const [accroche, setAccroche] = useState(depart?.accroche ?? "");
  const [prix, setPrix] = useState(depart ? centimesVersTexte(depart.prix_centimes) : "");
  const [lignes, setLignes] = useState<LignePackAdmin[]>(depart?.lignes ?? []);
  const [choixProduits, setChoixProduits] = useState<boolean[]>(
    (depart?.lignes ?? []).map((l) => l.produits_autorises.length > 0),
  );
  const [debut, setDebut] = useState(versChamp(depart?.debut ?? null));
  const [fin, setFin] = useState(versChamp(depart?.fin ?? null));
  const [afficherBulle, setAfficherBulle] = useState(depart?.afficher_bulle ?? true);
  const [afficherPanier, setAfficherPanier] = useState(depart?.afficher_panier ?? true);
  const [actif, setActif] = useState(depart?.actif ?? true);
  const [erreur, setErreur] = useState("");
  const [suppressionOuverte, setSuppressionOuverte] = useState(false);

  const retour = () => void navigate({ to: ".", search: (prev) => sans(prev, "pack") });
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["admin", "accueil"] });

  const prixCentimes = eurosVersCentimes(prix);
  const exemple =
    prixCentimes === null
      ? null
      : remiseExemple(
          lignes.map((l, rang) => ({
            categorieId: l.categorie_id,
            quantite: l.quantite,
            produits: choixProduits[rang] ? l.produits_autorises : [],
          })),
          donnees.produits
            .filter((p) => p.visible)
            .map((p) => ({ id: p.id, categorieId: p.categorie_id, prixCentimes: p.prix_centimes })),
          prixCentimes,
        );

  function changerLigne(rang: number, changement: Partial<LignePackAdmin>) {
    setLignes((avant) => avant.map((l, i) => (i === rang ? { ...l, ...changement } : l)));
  }

  const enregistrement = useMutation({
    mutationFn: async () => {
      if (nom.trim() === "") throw new Error(traduirePanel("Ajoute un nom."));
      if (prixCentimes === null) throw new Error(traduirePanel("Ajoute un prix en euros, par exemple 120."));
      if (lignes.length === 0) throw new Error(traduirePanel("Ajoute au moins un article dans le contenu du pack."));
      if (lignes.some((l, rang) => choixProduits[rang] && l.produits_autorises.length === 0)) {
        throw new Error(traduirePanel("Coche au moins un produit, ou choisis « Toute la catégorie »."));
      }
      const dateDebut = versDate(debut);
      const dateFin = versDate(fin);
      if (dateDebut && dateFin && dateFin <= dateDebut) throw new Error(traduirePanel("La fin doit être après le début."));
      return enregistrerPack(
        {
          ...(depart ? { id: depart.id } : {}),
          nom,
          accroche,
          prix_centimes: prixCentimes,
          actif,
          debut: dateDebut,
          fin: dateFin,
          afficher_bulle: afficherBulle,
          afficher_panier: afficherPanier,
          lignes: lignes.map((l, rang) => ({
            ...l,
            produits_autorises: choixProduits[rang] ? l.produits_autorises : [],
          })),
        },
        Math.max(0, ...donnees.packs.map((p) => p.ordre)) + 1,
      );
    },
    onSuccess: async () => {
      await rafraichir();
      toast.success(traduirePanel("Pack enregistré."));
      retour();
    },
    onError: (e) => setErreur(message(e)),
  });

  const suppression = useMutation({
    mutationFn: () => supprimerPack(identifiant),
    onSuccess: async () => {
      await rafraichir();
      toast.success(traduirePanel("Pack supprimé."));
      retour();
    },
    onError: (e) => toast.error(message(e)),
  });

  if (!nouveau && !depart) {
    return (
      <p className="text-destructive" role="alert">
        
        {traduirePanel("Ce pack n'existe plus.")}
      </p>
    );
  }

  const champ = "h-12 rounded-xl bg-background text-base md:text-base";
  const interrupteur = "flex min-h-12 items-center justify-between gap-3";

  return (
    <form
      noValidate
      aria-labelledby="titre-pack"
      onSubmit={(e) => {
        e.preventDefault();
        setErreur("");
        if (!enregistrement.isPending) enregistrement.mutate();
      }}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={retour}
          aria-label={traduirePanel("Retour à l'accueil du panel")}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </button>
        <h1 id="titre-pack" className="truncate font-display text-2xl">
          {nouveau ? traduirePanel("Nouveau pack") : traduirePanel("Pack")}
        </h1>
      </div>

      <section className="mt-4 space-y-4 rounded-3xl bg-card p-4">
        <div className="space-y-2">
          <Label htmlFor="pack-nom" className="text-base">
            
            {traduirePanel("Nom")}
          </Label>
          <Input id="pack-nom" value={nom} maxLength={30} onChange={(e) => setNom(e.target.value)} className={champ} />
          <p className="text-sm text-muted-foreground">
            
            {traduirePanel("Nom utilisé dans le panier et la commande. Le titre de la bulle se règle séparément dans Bulles promo.")}
          </p>
          <p className={`text-sm ${nom.trim().length > NOM_CONSEILLE ? "text-destructive" : "text-muted-foreground"}`}>
            {nom.trim().length} / {NOM_CONSEILLE}  {traduirePanel("caractères conseillés, pour rester lisible dans le panier.")}
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="pack-accroche" className="text-base">
            
            {traduirePanel("Accroche")}
          </Label>
          <Input
            id="pack-accroche"
            value={accroche}
            maxLength={40}
            placeholder={traduirePanel("Profite du")}
            onChange={(e) => setAccroche(e.target.value)}
            className={champ}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pack-prix" className="text-base">
            
            {traduirePanel("Prix du pack en euros")}
          </Label>
          <Input
            id="pack-prix"
            inputMode="decimal"
            placeholder="120"
            maxLength={9}
            value={prix}
            onChange={(e) => setPrix(e.target.value)}
            className={champ}
          />
        </div>
      </section>

      <section className="mt-3 rounded-3xl bg-card p-4" aria-labelledby="titre-contenu">
        <h2 id="titre-contenu" className="font-semibold">
          
          {traduirePanel("Contenu")}
        </h2>
        <p className="text-sm text-muted-foreground">
          
          {traduirePanel("Une ligne par article. La bulle du pack ouvre le catalogue sur la première ligne.")}
        </p>
        <ul className="mt-3 space-y-3" aria-label={traduirePanel("Contenu du pack")}>
          {lignes.map((ligne, rang) => {
            const produits = donnees.produits.filter((p) => p.categorie_id === ligne.categorie_id);
            return (
              <li key={rang} className="space-y-3 rounded-2xl border border-border p-3">
                <div className="flex items-center gap-2">
                  <Select
                    value={ligne.categorie_id}
                    onValueChange={(categorie_id) => changerLigne(rang, { categorie_id, produits_autorises: [] })}
                  >
                    <SelectTrigger aria-label={traduirePanel(`Catégorie de la ligne ${rang + 1}`)} className={`${champ} min-w-0 flex-1`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id} className="min-h-11 text-base">
                          {nomCategorie(c)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <button
                    type="button"
                    onClick={() => {
                      setLignes((avant) => avant.filter((_, i) => i !== rang));
                      setChoixProduits((avant) => avant.filter((_, i) => i !== rang));
                    }}
                    aria-label={traduirePanel(`Retirer la ligne ${rang + 1}`)}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border text-destructive"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium">{traduirePanel("Quantité")}</span>
                  <div className="flex items-center gap-1 rounded-full bg-background p-1">
                    <button
                      type="button"
                      disabled={ligne.quantite <= 1}
                      onClick={() => changerLigne(rang, { quantite: ligne.quantite - 1 })}
                      aria-label={traduirePanel(`Moins, ligne ${rang + 1}`)}
                      className="inline-flex size-11 items-center justify-center rounded-full bg-card disabled:opacity-40"
                    >
                      <Minus className="size-4" aria-hidden="true" />
                    </button>
                    <output className="min-w-8 text-center font-bold tabular-nums">{ligne.quantite}</output>
                    <button
                      type="button"
                      disabled={ligne.quantite >= 9}
                      onClick={() => changerLigne(rang, { quantite: ligne.quantite + 1 })}
                      aria-label={traduirePanel(`Plus, ligne ${rang + 1}`)}
                      className="inline-flex size-11 items-center justify-center rounded-full bg-card disabled:opacity-40"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className={interrupteur}>
                  <Label htmlFor={`ligne-${rang}-choix`} className="text-sm font-medium">
                    
                    {traduirePanel("Seulement certains produits")}
                  </Label>
                  <Switch
                    id={`ligne-${rang}-choix`}
                    checked={choixProduits[rang] ?? false}
                    onCheckedChange={(coche) =>
                      setChoixProduits((avant) => avant.map((v, i) => (i === rang ? coche : v)))
                    }
                  />
                </div>
                {choixProduits[rang] ? (
                  produits.length === 0 ? (
                    <p className="text-sm text-muted-foreground">{traduirePanel("Aucun produit dans cette catégorie.")}</p>
                  ) : (
                    <ul className="max-h-64 space-y-1 overflow-y-auto" aria-label={traduirePanel(`Produits de la ligne ${rang + 1}`)}>
                      {produits.map((p) => {
                        const coche = ligne.produits_autorises.includes(p.id);
                        return (
                          <li key={p.id}>
                            <label className="flex min-h-11 items-center gap-3 rounded-xl px-2">
                              <input
                                type="checkbox"
                                checked={coche}
                                onChange={() =>
                                  changerLigne(rang, {
                                    produits_autorises: coche
                                      ? ligne.produits_autorises.filter((id) => id !== p.id)
                                      : [...ligne.produits_autorises, p.id],
                                  })
                                }
                                className="size-5 accent-foreground"
                              />
                              <span className="min-w-0 flex-1 truncate text-sm">
                                {p.nom}
                                <span className="text-muted-foreground">
                                  {" "}
                                  · {p.reference} · {prixPanel(p.prix_centimes)}
                                  {p.visible ? "" : traduirePanel(" · caché")}
                                </span>
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )
                ) : null}
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          disabled={categories.length === 0 || lignes.length >= 8}
          onClick={() => {
            const premiere = categories.find((c) => !lignes.some((l) => l.categorie_id === c.id)) ?? categories[0];
            if (!premiere) return;
            setLignes((avant) => [...avant, { categorie_id: premiere.id, quantite: 1, produits_autorises: [] }]);
            setChoixProduits((avant) => [...avant, false]);
          }}
          className="mt-3 inline-flex min-h-12 h-auto w-full items-center justify-center gap-2 rounded-full border border-dashed border-foreground text-base font-medium disabled:opacity-40 whitespace-normal break-words"
        >
          <Plus className="size-5" aria-hidden="true" />
          
          {traduirePanel("Ajouter un article")}
        </button>
        <p className="mt-3 rounded-2xl bg-background p-3 text-sm" role="status" data-testid="remise-exemple">
          {prixCentimes === null || lignes.length === 0
            ? traduirePanel("Ajoute un prix et un contenu pour voir la remise d'exemple.")
            : exemple === null
              ? traduirePanel("Pas de remise d'exemple : une ligne n'a aucun produit en vente.")
              : exemple.maxi === 0
                ? traduirePanel("Avec les prix actuels, ce pack ne fait gagner aucune remise.")
                : exemple.mini === exemple.maxi
                  ? traduirePanel(`Remise d'exemple avec les prix actuels : ${prixPanel(exemple.mini)}.`)
                  : traduirePanel(`Remise d'exemple avec les prix actuels : de ${prixPanel(exemple.mini)} à ${prixPanel(exemple.maxi)}, selon les articles choisis.`)}
        </p>
      </section>

      <section className="mt-3 space-y-4 rounded-3xl bg-card p-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="pack-debut" className="text-base">
              
              {traduirePanel("Début (facultatif)")}
            </Label>
            <Input
              id="pack-debut"
              type="datetime-local"
              value={debut}
              onChange={(e) => setDebut(e.target.value)}
              className={champ}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="pack-fin" className="text-base">
              
              {traduirePanel("Fin (facultative)")}
            </Label>
            <Input
              id="pack-fin"
              type="datetime-local"
              value={fin}
              onChange={(e) => setFin(e.target.value)}
              className={champ}
            />
          </div>
        </div>
        <div className={interrupteur}>
          <Label htmlFor="pack-bulle" className="text-base">
            
            {traduirePanel("Afficher en bulle")}
          </Label>
          <Switch id="pack-bulle" checked={afficherBulle} onCheckedChange={setAfficherBulle} />
        </div>
        <div className={interrupteur}>
          <Label htmlFor="pack-panier" className="text-base">
            
            {traduirePanel("Afficher dans le panier")}
          </Label>
          <Switch id="pack-panier" checked={afficherPanier} onCheckedChange={setAfficherPanier} />
        </div>
        <div className={interrupteur}>
          <Label htmlFor="pack-actif" className="text-base">
            
            {traduirePanel("Actif")}
          </Label>
          <Switch id="pack-actif" checked={actif} onCheckedChange={setActif} />
        </div>
      </section>

      {!nouveau && (
        <button
          type="button"
          onClick={() => setSuppressionOuverte(true)}
          className="mt-3 inline-flex min-h-12 h-auto w-full items-center justify-center gap-2 rounded-full border border-border bg-card text-base font-medium text-destructive whitespace-normal break-words"
        >
          <Trash2 className="size-5" aria-hidden="true" />
          
          {traduirePanel("Supprimer ce pack")}
        </button>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-3xl">
          {erreur && (
            <p className="mb-2 text-sm text-destructive" role="alert">
              {traduirePanel((erreur)??"")}
            </p>
          )}
          <Button type="submit" disabled={enregistrement.isPending} className="h-13 w-full rounded-full text-base font-bold whitespace-normal break-words">
            {enregistrement.isPending ? traduirePanel("Enregistrement…") : traduirePanel("Enregistrer")}
          </Button>
        </div>
      </div>

      <AlertDialog open={suppressionOuverte} onOpenChange={setSuppressionOuverte}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{traduirePanel("Supprimer ce pack ?")}</AlertDialogTitle>
            <AlertDialogDescription>
              
              {traduirePanel("Sa bulle sera coupée. Les anciennes commandes gardent leur copie du pack.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12 h-auto rounded-full whitespace-normal break-words">{traduirePanel("Annuler")}</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={suppression.isPending}
              onClick={() => suppression.mutate()}
              className="min-h-12 h-auto rounded-full whitespace-normal break-words"
            >
              
              {traduirePanel("Supprimer")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
