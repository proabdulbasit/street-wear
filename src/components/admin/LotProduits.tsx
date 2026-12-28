import {prixPanel} from "./langue-panel";
import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import type { LigneProduit } from "@/components/admin/donnees";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { appliquerAuLot } from "@/lib/produits-admin.functions";
import {
  eurosVersCentimes,
  
  manquePublication,
  phraseManque,
  prixDuLot,
  type ModePrix,
} from "@/lib/produits";

const MODES: { cle: ModePrix; nom: string; champ: string }[] = [
  { cle: "fixe", nom: "Même prix", champ: "Nouveau prix en euros" },
  { cle: "baisse", nom: "Baisser de", champ: "Montant à retirer en euros" },
  { cle: "hausse", nom: "Augmenter de", champ: "Montant à ajouter en euros" },
];

function pluriel(nombre: number): string {
  return nombre > 1 ? traduirePanel(`${nombre} produits`) : traduirePanel("1 produit");
}

function noms(produits: { nom: string; reference: string }[]): string {
  return produits.map((p) => `« ${p.nom} » (${p.reference})`).join(", ");
}

const REFUS: Record<string, string> = {
  absent: "Un de ces produits n'existe plus. Rien n'a été changé.",
  invalide: "Ce changement n'a pas pu être appliqué. Rien n'a été changé.",
  interdit: "Ta connexion n'est plus valable. Reconnecte-toi.",
};

/** Barre des produits cochés : cacher, afficher ou changer le prix, pour tous ou pour aucun. */
export function BarreLot({
  choisis,
  onFait,
  onTerminer,
}: {
  choisis: LigneProduit[];
  /** Après un changement : la liste est relue et les cases décochées. */
  onFait: () => void;
  onTerminer: () => void;
}) {
useLanguePanel();

  const envoyer = useServerFn(appliquerAuLot);
  const [prixOuvert, setPrixOuvert] = useState(false);

  const visibilite = useMutation({
    mutationFn: (action: "cacher" | "afficher") =>
      envoyer({ data: { action, ids: choisis.map((p) => p.id) } }),
    onSuccess: (reponse, action) => {
      if (reponse.etat === "ok") {
        toast.success(
          traduirePanel(reponse.nombre===1?(action==="cacher"?"1 produit caché.":"1 produit affiché."):(action==="cacher"?`${reponse.nombre} produits cachés.`:`${reponse.nombre} produits affichés.`)),
        );
        onFait();
      } else if (reponse.etat === "incomplet") {
        toast.error(
          traduirePanel(`Rien n'a été affiché. Incomplet (photo, titre ou prix) : ${noms(reponse.produits)}.`),
        );
      } else if (reponse.etat !== "change") {
        toast.error(traduirePanel(REFUS[reponse.etat] ?? "Rien n'a été changé."));
        onFait();
      }
    },
    onError: () => toast.error(traduirePanel("Le changement a échoué. Rien n'a été changé.")),
  });

  function afficher() {
    // Un produit incomplet ne peut pas être affiché : il est nommé, et rien n'est envoyé.
    const incomplets = choisis.flatMap((p) => {
      const manque = manquePublication({
        nom: p.nom,
        prixCentimes: p.prix_centimes,
        nombrePhotos: p.nombre_photos,
      });
      return manque.length > 0
        ? [traduirePanel(`« ${p.nom} » (${p.reference}) : il manque ${traduirePanel(phraseManque(manque))}`)]
        : [];
    });
    if (incomplets.length > 0) {
      toast.error(traduirePanel(`Rien n'a été affiché. ${incomplets.join(" ; ")}.`), { duration: 8000 });
      return;
    }
    visibilite.mutate("afficher");
  }

  const vide = choisis.length === 0;
  const bouton =
    "h-11 rounded-full border border-border bg-card text-sm font-semibold disabled:opacity-40";
  return (
    <>
      <div
        role="region"
        aria-label={traduirePanel("Produits cochés")}
        className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-border bg-background"
      >
        <div className="mx-auto max-w-3xl px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold" aria-live="polite">
              {vide
                ? traduirePanel("Coche des produits")
                : traduirePanel(choisis.length===1?"1 produit coché":`${choisis.length} produits cochés`)}
            </p>
            <button
              type="button"
              onClick={onTerminer}
              className="min-h-11 h-auto rounded-full px-3 text-sm font-semibold underline underline-offset-4 whitespace-normal break-words"
            >
              
              {traduirePanel("Terminer")}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={vide || visibilite.isPending}
              onClick={() => visibilite.mutate("cacher")}
              className={bouton}
            >
              
              {traduirePanel("Cacher")}
            </button>
            <button
              type="button"
              disabled={vide || visibilite.isPending}
              onClick={afficher}
              className={bouton}
            >
              
              {traduirePanel("Afficher")}
            </button>
            <button
              type="button"
              disabled={vide || visibilite.isPending}
              onClick={() => setPrixOuvert(true)}
              className={bouton}
            >
              
              {traduirePanel("Prix")}
            </button>
          </div>
        </div>
      </div>
      {prixOuvert && (
        <PrixDuLot
          choisis={choisis}
          onFermer={() => setPrixOuvert(false)}
          onFait={() => {
            setPrixOuvert(false);
            onFait();
          }}
        />
      )}
    </>
  );
}

function PrixDuLot({
  choisis,
  onFermer,
  onFait,
}: {
  choisis: LigneProduit[];
  onFermer: () => void;
  onFait: () => void;
}) {
useLanguePanel();

  const envoyer = useServerFn(appliquerAuLot);
  const [mode, setMode] = useState<ModePrix>("fixe");
  const [saisie, setSaisie] = useState("");
  const montant = eurosVersCentimes(saisie);
  const apercu = choisis.map((p) => ({
    ...p,
    nouveau: montant === null || montant <= 0 ? null : prixDuLot(p.prix_centimes, mode, montant),
  }));
  const pret = montant !== null && montant > 0;
  const impossibles = pret ? apercu.filter((p) => p.nouveau === null) : [];
  const valide = pret && impossibles.length === 0;

  const application = useMutation({
    mutationFn: () =>
      envoyer({
        data: {
          action: "prix",
          lignes: apercu.flatMap((p) =>
            p.nouveau === null ? [] : [{ id: p.id, ancien: p.prix_centimes, nouveau: p.nouveau }],
          ),
        },
      }),
    onSuccess: (reponse) => {
      if (reponse.etat === "ok") {
        toast.success(traduirePanel(`Prix changé pour ${pluriel(reponse.nombre)}.`));
      } else if (reponse.etat === "change") {
        toast.error(
          traduirePanel(`Rien n'a été changé : le prix de ${noms(reponse.produits)} a changé entre-temps. Recommence.`),
          { duration: 8000 },
        );
      } else if (reponse.etat !== "incomplet") {
        toast.error(traduirePanel(REFUS[reponse.etat] ?? "Rien n'a été changé."));
      }
      onFait();
    },
    onError: () => toast.error(traduirePanel("Le changement de prix a échoué. Rien n'a été changé.")),
  });

  const champ = MODES.find((m) => m.cle === mode)?.champ ?? "";
  return (
    <AlertDialog open onOpenChange={(etat) => !etat && !application.isPending && onFermer()}>
      <AlertDialogContent className="max-h-[calc(100svh-2rem)] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-3xl p-4 sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-left font-display text-xl">
            
            {traduirePanel("Changer le prix")}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-left text-base text-foreground">
            {pluriel(choisis.length)}{traduirePanel(". Le changement passe pour tous, ou pour aucun.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid grid-cols-3 gap-1" role="group" aria-label={traduirePanel("Type de changement")}>
          {MODES.map((m) => (
            <button
              key={m.cle}
              type="button"
              aria-pressed={mode === m.cle}
              onClick={() => setMode(m.cle)}
              className={`h-12 shrink-0 rounded-full border px-1 text-xs font-semibold leading-tight ${mode === m.cle ? "border-foreground bg-primary text-primary-foreground" : "border-border bg-card"}`}
            >
              {traduirePanel(m.nom)}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          <Label htmlFor="prix-lot" className="text-base">
            {traduirePanel(champ)}
          </Label>
          <Input
            id="prix-lot"
            inputMode="decimal"
            placeholder="59,90"
            maxLength={9}
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            className="h-12 rounded-xl bg-card text-base md:text-base"
          />
        </div>
        <ul
          className="max-h-56 divide-y divide-border overflow-y-auto rounded-2xl border border-border"
          aria-label={traduirePanel("Ancien et nouveau prix")}
        >
          {apercu.map((p) => (
            <li
              key={p.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{p.nom}</span>
                <span className="block text-xs text-muted-foreground">{p.reference}</span>
              </span>
              <span className="text-right text-sm">
                <span className="text-muted-foreground">{prixPanel(p.prix_centimes)}</span>
                {pret && (
                  <>
                    {" → "}
                    {p.nouveau === null ? (
                      <strong className="text-destructive">{traduirePanel("impossible")}</strong>
                    ) : (
                      <strong>{prixPanel(p.nouveau)}</strong>
                    )}
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
        {impossibles.length > 0 && (
          <p role="alert" className="text-sm text-destructive">
            
            {traduirePanel("Le prix tomberait à zéro ou moins pour")} {noms(impossibles)}{traduirePanel(". Rien ne sera changé.")}
          </p>
        )}
        <AlertDialogFooter className="grid grid-cols-2 gap-2 sm:flex-none sm:space-x-0">
          <button
            type="button"
            disabled={application.isPending}
            onClick={onFermer}
            className="min-h-12 h-auto rounded-full border border-border bg-card text-base font-medium whitespace-normal break-words"
          >
            
            {traduirePanel("Retour")}
          </button>
          <button
            type="button"
            disabled={!valide || application.isPending}
            onClick={() => application.mutate()}
            className="min-h-12 h-auto rounded-full bg-primary px-2 text-base font-semibold text-primary-foreground disabled:opacity-50 whitespace-normal break-words"
          >
            {application.isPending ? traduirePanel("En cours…") : traduirePanel("Appliquer")}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
