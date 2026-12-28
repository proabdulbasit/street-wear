import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";

import { chargerStock } from "@/components/admin/donnees";
import { SaisieStock } from "@/components/admin/Stock";
import { Confirmer } from "@/components/admin/Confirmer";
import { Input } from "@/components/ui/input";
import { appliquerAuLot, modifierLaTaille } from "@/lib/produits-admin.functions";
import { confirmationTaille, erreurTaille, normaliserTaille, ordonnerTailles } from "@/lib/tailles";

/** Les tailles appartiennent au produit ; leur stock et les commandes sont revérifiés par le serveur. */
export function TaillesProduit({
  id,
  tailles,
  stocksLus,
  valeurs,
  unique,
  visible,
  seuil,
  indisponible,
  onChange,
  onTailles,
  onCacher,
}: {
  id: string | null;
  tailles: string[];
  stocksLus: Record<string, number>;
  valeurs: Record<string, number>;
  unique: boolean;
  visible: boolean;
  seuil: number;
  indisponible: boolean;
  onChange: (taille: string, stock: number) => void;
  onTailles: (tailles: string[], stocks: Record<string, number>) => void;
  onCacher: () => void;
}) {
useLanguePanel();

  const [ajout, setAjout] = useState(false);
  const [saisie, setSaisie] = useState("");
  const [suppression, setSuppression] = useState<string | null>(null);
  const [erreur, setErreur] = useState("");
  const [derniere, setDerniere] = useState(false);
  const [conflit, setConflit] = useState(false);
  const envoyer = useServerFn(modifierLaTaille);
  const cacher = useServerFn(appliquerAuLot);
  const client = useQueryClient();

  async function rafraichir() {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["admin", "produits"] }),
      client.invalidateQueries({ queryKey: ["admin", "produit"] }),
      client.invalidateQueries({ queryKey: ["admin", traduirePanel("stock")] }),
      client.invalidateQueries({ queryKey: ["catalogue"] }),
      client.invalidateQueries({ queryKey: ["fiche"] }),
      client.invalidateQueries({ queryKey: ["choix"] }),
      client.invalidateQueries({ queryKey: ["panier"] }),
    ]);
  }
  const modification = useMutation({
    mutationFn: async (demande: { action: "ajouter" | "supprimer"; taille: string }) => {
      if (!id) {
        const suite =
          demande.action === "ajouter"
            ? ordonnerTailles([...tailles, demande.taille])
            : tailles.filter((t) => t !== demande.taille);
        const stocks = { ...stocksLus };
        if (demande.action === "ajouter") stocks[demande.taille] = 0;
        else delete stocks[demande.taille];
        return { etat: "ok" as const, tailles: suite, stocks };
      }
      return envoyer({
        data: { produitId: id, ...demande, attendu: stocksLus[demande.taille] ?? 0 },
      });
    },
    onSuccess: async (reponse, demande) => {
      if (reponse.etat === "ok") {
        onTailles(reponse.tailles, reponse.stocks);
        setErreur("");
        setConflit(false);
        setDerniere(false);
        setSuppression(null);
        setSaisie("");
        setAjout(false);
        await rafraichir();
        toast.success(
          demande.action === "ajouter" ? traduirePanel("Taille ajoutée, stock à 0.") : traduirePanel("Taille supprimée."),
        );
      } else if (reponse.etat === "commande") {
        setErreur(
          traduirePanel(`Suppression refusée : cette taille est dans ${reponse.numeros.length > 1 ? "les commandes" : "la commande"} à valider ${reponse.numeros.join(", ")}.`),
        );
      } else if (reponse.etat === "conflit") {
        const c = reponse.conflits[0];
        setConflit(true);
        setErreur(
          c
            ? traduirePanel(`Le stock a changé : avant ${c.attendu}, maintenant ${c.actuel}. Rien n'a été supprimé. Relis le stock avant de confirmer à nouveau.`)
            : traduirePanel("Le stock a changé. Rien n'a été supprimé."),
        );
      } else if (reponse.etat === "derniere") {
        setDerniere(true);
        setErreur(
          traduirePanel("La dernière taille d'un produit visible ne peut pas être supprimée. Cache le produit d'abord."),
        );
      } else {
        setErreur(
          reponse.etat === "doublon"
            ? traduirePanel("Cette taille existe déjà.")
            : reponse.etat === "interdit"
              ? traduirePanel("Reconnecte-toi avant de modifier cette taille.")
              : traduirePanel("Cette taille n'a pas pu être modifiée. Rouvre la fiche."),
        );
      }
    },
    onError: () => setErreur(traduirePanel("La taille n'a pas pu être modifiée. Réessaie.")),
  });
  const masquage = useMutation({
    mutationFn: () => {
      if (!id) throw new Error(traduirePanel("Produit non enregistré"));
      return cacher({ data: { action: "cacher", ids: [id] } });
    },
    onSuccess: async (r) => {
      if (r.etat !== "ok") {
        setErreur(traduirePanel("Le produit n'a pas pu être caché."));
        return;
      }
      onCacher();
      setSuppression(null);
      setDerniere(false);
      setErreur("");
      await rafraichir();
      toast.success(traduirePanel("Produit caché. Tu peux maintenant supprimer sa dernière taille."));
    },
    onError: () => setErreur(traduirePanel("Le produit n'a pas pu être caché.")),
  });
  const relecture = useMutation({
    mutationFn: () => {
      if (!id) throw new Error(traduirePanel("Produit non enregistré"));
      return chargerStock(id);
    },
    onSuccess: (stocks) => {
      onTailles(tailles, stocks);
      setConflit(false);
      setErreur("");
      setSuppression(null);
    },
    onError: () => setErreur(traduirePanel("Le stock n'a pas pu être relu.")),
  });
  const occupe =
    indisponible || modification.isPending || masquage.isPending || relecture.isPending;
  function ajouter() {
    const refus = erreurTaille(saisie, tailles);
    if (refus) {
      setErreur(refus);
      return;
    }
    modification.mutate({ action: "ajouter", taille: normaliserTaille(saisie) });
  }
  function retirer(taille: string) {
    if (occupe) return;
    setSuppression(taille);
    setErreur("");
    setConflit(false);
    setDerniere(visible && tailles.length <= 1);
  }
  return (
    <>
      <SaisieStock
        tailles={tailles}
        valeurs={valeurs}
        seuil={seuil}
        onChange={onChange}
        {...(!unique && !occupe ? { onSupprimer: retirer } : {})}
      />
      {!unique ? (
        <div className="mt-3">
          {ajout ? (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <Input
                aria-label={traduirePanel("Nouvelle taille")}
                placeholder="XXL, 42.5…"
                value={saisie}
                maxLength={40}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!occupe) ajouter();
                  }
                }}
                onChange={(e) => {
                  setSaisie(e.target.value);
                  setErreur("");
                }}
                className="h-11 min-w-0 text-base"
              />
              <button
                type="button"
                onClick={ajouter}
                disabled={occupe}
                className="min-h-11 h-auto rounded-full bg-primary px-4 font-semibold text-primary-foreground disabled:opacity-50 whitespace-normal break-words"
              >
                
                {traduirePanel("Ajouter")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAjout(false);
                  setErreur("");
                }}
                className="col-span-2 min-h-11 h-auto text-sm underline whitespace-normal break-words"
              >
                
                {traduirePanel("Annuler l'ajout")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={occupe}
              onClick={() => {
                setAjout(true);
                setErreur("");
              }}
              className="min-h-11 h-auto rounded-full border border-border px-4 font-semibold disabled:opacity-50 whitespace-normal break-words"
            >
              
              {traduirePanel("Ajouter une taille")}
            </button>
          )}
          {!suppression && erreur ? (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {traduirePanel((erreur)??"")}
            </p>
          ) : null}
        </div>
      ) : null}
      <Confirmer
        ouvert={suppression !== null}
        titre={derniere ? traduirePanel("Dernière taille") : traduirePanel("Supprimer une taille")}
        texte={
          derniere
            ? traduirePanel("La dernière taille d'un produit visible ne peut pas être supprimée. Tu peux cacher le produit.")
            : traduirePanel(confirmationTaille(suppression ?? "", stocksLus[suppression ?? ""] ?? 0))
        }
        action={derniere ? traduirePanel("Cacher le produit") : conflit ? traduirePanel("Relire le stock") : traduirePanel("Supprimer")}
        danger={!derniere && !conflit}
        enCours={occupe}
        onConfirmer={() => {
          if (derniere) masquage.mutate();
          else if (conflit) relecture.mutate();
          else if (suppression) modification.mutate({ action: "supprimer", taille: suppression });
        }}
        onFermer={() => {
          setSuppression(null);
          setErreur("");
        }}
      >
        {erreur ? (
          <p role="alert" className="text-sm text-destructive">
            {traduirePanel((erreur)??"")}
          </p>
        ) : null}
      </Confirmer>
    </>
  );
}
