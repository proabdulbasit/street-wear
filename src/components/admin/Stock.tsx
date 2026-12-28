import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { chargerStock } from "@/components/admin/donnees";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { enregistrerLeStock } from "@/lib/produits-admin.functions";
import {
  changementsStock,
  etatStock,
  quantiteValide,
  resoudreConflits,
  type ConflitStock,
} from "@/lib/produits";

function nomTaille(taille: string, tailles: readonly string[]): string {
  return tailles.length === 1 && taille === "UNIQUE" ? traduirePanel("Quantité") : taille;
}

/** Une ligne par taille : boutons − et +, saisie directe. Jamais sous zéro. */
export function SaisieStock({
  tailles,
  valeurs,
  seuil,
  onChange,
  onSupprimer,
}: {
  tailles: readonly string[];
  valeurs: Record<string, number>;
  seuil: number;
  onChange: (taille: string, quantite: number) => void;
  onSupprimer?: (taille: string) => void;
}) {
useLanguePanel();

  return (
    <ul className="divide-y divide-border">
      {tailles.map((taille) => {
        const quantite = valeurs[taille] ?? 0;
        const nom = nomTaille(taille, tailles);
        const etat = etatStock(quantite, seuil);
        const fixer = (valeur: number) => onChange(taille, Math.max(0, Math.min(999, valeur)));
        return (
          <li key={taille} className="flex items-center justify-between gap-2 py-2">
            <span className="flex min-w-0 items-center gap-1">
              {onSupprimer ? <button type="button" aria-label={traduirePanel(`Supprimer la taille ${taille}`)}
                onClick={() => onSupprimer(taille)} className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border">×</button> : null}
              <span className="min-w-0">
              <span className="block font-medium">{nom}</span>
              {etat !== "ok" && (
                <span
                  className={`block text-xs font-semibold ${etat === "epuise" ? "text-destructive" : ""}`}
                >
                  {etat === "epuise" ? traduirePanel("Épuisé") : traduirePanel("Stock bas")}
                </span>
              )}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => fixer(quantite - 1)}
                disabled={quantite === 0}
                aria-label={traduirePanel(`Retirer 1 : ${nom}`)}
                className="inline-flex size-11 items-center justify-center rounded-full border border-border disabled:opacity-40"
              >
                <Minus className="size-4" aria-hidden="true" />
              </button>
              <Input
                inputMode="numeric"
                aria-label={traduirePanel(`Stock : ${nom}`)}
                value={String(quantite)}
                onFocus={(e) => e.target.select()}
                onChange={(e) => fixer(quantiteValide(e.target.value))}
                className="h-11 w-16 rounded-xl text-center text-base md:text-base"
              />
              <button
                type="button"
                onClick={() => fixer(quantite + 1)}
                aria-label={traduirePanel(`Ajouter 1 : ${nom}`)}
                className="inline-flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground"
              >
                <Plus className="size-4" aria-hidden="true" />
              </button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Le stock a changé pendant la modification : rien n'est écrasé sans le choix du propriétaire. */
export function ConflitDeStock({
  conflits,
  tailles,
  enCours,
  onGarder,
  onMettre,
}: {
  conflits: ConflitStock[] | null;
  tailles: readonly string[];
  enCours: boolean;
  onGarder: () => void;
  onMettre: () => void;
}) {
useLanguePanel();

  return (
    <AlertDialog open={conflits !== null}>
      <AlertDialogContent className="max-w-[calc(100vw-2rem)] rounded-3xl sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-left font-display text-xl">
            
            {traduirePanel("Le stock a changé")}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-left text-base text-foreground">
            
            {traduirePanel("Une commande ou une autre modification a changé ce stock pendant que tu le modifiais. Rien n'a été enregistré.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="space-y-2" aria-label={traduirePanel("Tailles changées")}>
          {(conflits ?? []).map((c) => (
            <li key={c.taille} className="rounded-2xl border border-border p-3">
              <p className="font-semibold">{nomTaille(c.taille, tailles)}</p>
              <dl className="mt-1 grid grid-cols-3 gap-2 text-center text-sm">
                <div>
                  <dt className="text-muted-foreground">{traduirePanel("Avant")}</dt>
                  <dd className="font-mono text-lg">{c.attendu}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{traduirePanel("Nouvelle")}</dt>
                  <dd className="font-mono text-lg font-bold">{c.actuel}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">{traduirePanel("La mienne")}</dt>
                  <dd className="font-mono text-lg font-bold">{c.voulu}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
        <AlertDialogFooter className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:flex-none sm:space-x-0">
          <button
            type="button"
            disabled={enCours}
            onClick={onGarder}
            className="min-h-12 h-auto rounded-full border border-border bg-card px-3 text-base font-semibold disabled:opacity-60 whitespace-normal break-words"
          >
            
            {traduirePanel("Garder la nouvelle")}
          </button>
          <button
            type="button"
            disabled={enCours}
            onClick={onMettre}
            className="min-h-12 h-auto rounded-full bg-primary px-3 text-base font-semibold text-primary-foreground disabled:opacity-60 whitespace-normal break-words"
          >
            
            {traduirePanel("Mettre la mienne")}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const REFUS: Record<string, string> = {
  absent: "Ce produit n'existe plus.",
  invalide: "Ce stock n'a pas pu être enregistré : les tailles ont changé. Rouvre la fenêtre.",
  interdit: "Ta connexion n'est plus valable. Reconnecte-toi.",
};

/** Petite fenêtre de stock, ouverte depuis la liste, sans passer par la fiche. */
export function StockRapide({
  produit,
  tailles,
  seuil,
  onFermer,
}: {
  produit: { id: string; nom: string; reference: string };
  tailles: readonly string[];
  seuil: number;
  onFermer: () => void;
}) {
useLanguePanel();

  const queryClient = useQueryClient();
  const envoyer = useServerFn(enregistrerLeStock);
  // Le stock est relu à l'ouverture : la liste peut dater de quelques minutes.
  const lecture = useQuery({
    queryKey: ["admin", traduirePanel("stock"), produit.id],
    queryFn: () => chargerStock(produit.id),
    staleTime: 0,
    gcTime: 0,
    // La valeur lue à l'ouverture reste la référence : le serveur la compare au moment d'enregistrer.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const [lus, setLus] = useState<Record<string, number> | null>(null);
  const [saisis, setSaisis] = useState<Record<string, number>>({});
  const [conflits, setConflits] = useState<ConflitStock[] | null>(null);
  const base = lus ?? lecture.data ?? {};
  const valeurs = { ...base, ...saisis };
  const changements = changementsStock(tailles, base, valeurs);

  const enregistrement = useMutation({
    mutationFn: async (etat: { lus: Record<string, number>; saisis: Record<string, number> }) => {
      const lignes = changementsStock(tailles, etat.lus, { ...etat.lus, ...etat.saisis });
      if (lignes.length === 0) return { etat: "rien" as const };
      return envoyer({ data: { produitId: produit.id, lignes } });
    },
    onSuccess: async (reponse) => {
      if (reponse.etat === "conflit") {
        setConflits(reponse.conflits);
        return;
      }
      setConflits(null);
      await queryClient.invalidateQueries({ queryKey: ["admin", "produits"] });
      await queryClient.invalidateQueries({ queryKey: ["admin", "produit"] });
      if (reponse.etat === "ok") toast.success(traduirePanel("Stock enregistré."));
      else if (reponse.etat === "rien") toast(traduirePanel("Le stock n'a pas été changé."));
      else toast.error(traduirePanel(REFUS[reponse.etat] ?? "Le stock n'a pas pu être enregistré."));
      onFermer();
    },
    onError: () => toast.error(traduirePanel("Le stock n'a pas pu être enregistré. Réessaie.")),
  });

  function resoudre(choix: "garder" | "mettre") {
    if (!conflits) return;
    const suite = resoudreConflits(base, valeurs, conflits, choix);
    setLus(suite.lus);
    setSaisis(suite.saisis);
    enregistrement.mutate(suite);
  }

  return (
    <>
      <AlertDialog open onOpenChange={(etat) => !etat && !enregistrement.isPending && onFermer()}>
        <AlertDialogContent className="max-h-[calc(100svh-2rem)] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-3xl p-4 sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-left font-display text-xl">{traduirePanel("Stock")}</AlertDialogTitle>
            <AlertDialogDescription className="text-left text-base text-foreground">
              {produit.nom} · {produit.reference}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {lecture.isPending ? (
            <p role="status" className="text-muted-foreground">
              
              {traduirePanel("Chargement…")}
            </p>
          ) : lecture.isError ? (
            <p role="alert" className="text-destructive">
              
              {traduirePanel("Le stock n'a pas pu être chargé.")}
            </p>
          ) : (
            <SaisieStock
              tailles={tailles}
              valeurs={valeurs}
              seuil={seuil}
              onChange={(taille, quantite) =>
                setSaisis((avant) => ({ ...avant, [taille]: quantite }))
              }
            />
          )}
          <AlertDialogFooter className="grid grid-cols-2 gap-2 sm:flex-none sm:space-x-0">
            <button
              type="button"
              disabled={enregistrement.isPending}
              onClick={onFermer}
              className="min-h-12 h-auto rounded-full border border-border bg-card text-base font-medium whitespace-normal break-words"
            >
              
              {traduirePanel("Fermer")}
            </button>
            <button
              type="button"
              disabled={enregistrement.isPending || !lecture.isSuccess || changements.length === 0}
              onClick={() => enregistrement.mutate({ lus: base, saisis })}
              className="min-h-12 h-auto rounded-full bg-primary text-base font-semibold text-primary-foreground disabled:opacity-50 whitespace-normal break-words"
            >
              {enregistrement.isPending ? traduirePanel("En cours…") : traduirePanel("Enregistrer")}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <ConflitDeStock
        conflits={conflits}
        tailles={tailles}
        enCours={enregistrement.isPending}
        onGarder={() => resoudre("garder")}
        onMettre={() => resoudre("mettre")}
      />
    </>
  );
}
