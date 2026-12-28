import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { ReactNode } from "react";

/** Demande de confirmation avant une action qui ne se rattrape pas. */
export function Confirmer({
  ouvert,
  titre,
  texte,
  action,
  enCours,
  onConfirmer,
  onFermer,
  children,
  danger = true,
}: {
  ouvert: boolean;
  titre: string;
  texte: string;
  action: string;
  enCours: boolean;
  onConfirmer: () => void;
  onFermer: () => void;
  children?: ReactNode;
  danger?: boolean;
}) {
useLanguePanel();

  return (
    <AlertDialog open={ouvert} onOpenChange={(etat) => !etat && !enCours && onFermer()}>
      <AlertDialogContent className="max-w-[calc(100vw-2rem)] rounded-3xl sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-left font-display text-xl">{titre}</AlertDialogTitle>
          <AlertDialogDescription className="text-left text-base text-foreground">
            {texte}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter className="grid grid-cols-2 gap-2 sm:flex-none sm:space-x-0">
          <AlertDialogCancel disabled={enCours} className="mt-0 min-h-12 h-auto rounded-full text-base whitespace-normal break-words">
            
            {traduirePanel("Retour")}
          </AlertDialogCancel>
          <button
            type="button"
            disabled={enCours}
            onClick={onConfirmer}
            className={`h-12 rounded-full px-4 text-base font-semibold disabled:opacity-60 ${danger ? "bg-destructive text-destructive-foreground" : "bg-primary text-primary-foreground"}`}
          >
            {enCours ? traduirePanel("En cours…") : action}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
