import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";

import { requeteEtatPanier } from "@/lib/catalogue-requetes";
import { calculerPanier, type ArticlePublic } from "@/lib/panier";
import { couperBulle } from "@/lib/panier-affichage";
import { formaterPrix } from "@/lib/produits";

import { RappelPanier } from "./BullePanier";
import { brouillonActuel, usePanier } from "./panier-appareil";
import { useSite } from "./Site";

/**
 * Rappel du panier en bas du catalogue. Il ne calcule rien de nouveau : il lit l'état du panier
 * sur le serveur et affiche le total avec la règle du panier (packs et code promo compris).
 */
export function RappelCatalogue({ cache }: { cache: boolean }) {
  const { t } = useSite();
  const navigate = useNavigate();
  const panier = usePanier();
  const demandes = useMemo(
    () => panier.map(({ id, taille, quantite }) => ({ id, taille, quantite })),
    [panier],
  );
  const lecture = useQuery({
    ...requeteEtatPanier(demandes),
    enabled: demandes.length > 0,
    placeholderData: keepPreviousData,
    refetchOnMount: "always",
  });
  const etat = lecture.data;

  // Comme dans le panier : un article que le serveur n'a pas encore confirmé compte au prix gardé
  // sur l'appareil, un article retiré ne compte plus.
  const calcul = useMemo(() => {
    const articles: ArticlePublic[] = [];
    for (const ligne of panier) {
      if (articles.some((a) => a.id === ligne.id)) continue;
      const article = etat?.articles.find((a) => a.id === ligne.id);
      if (article) articles.push(article);
      else if (!etat?.ids.includes(ligne.id)) {
        const stocks: Record<string, number> = {};
        for (const autre of panier)
          if (autre.id === ligne.id) stocks[autre.taille] = autre.quantite;
        articles.push({ id: ligne.id, categorieId: "", prixCentimes: ligne.prixCentimes, stocks });
      }
    }
    return calculerPanier(demandes, articles, etat?.packs ?? [], brouillonActuel().code);
  }, [panier, demandes, etat]);

  const pieces = calcul.pieces;
  const textePieces = `${pieces} ${t(pieces === 1 ? "panier.piece" : "panier.pieces")}`;

  return (
    <RappelPanier
      gauche={couperBulle(t("bulle.rappel")).gauche}
      prix={calcul.totalCentimes / 100}
      pieces={pieces}
      textePieces={textePieces}
      formatPrix={(euros) => formaterPrix(Math.round(euros * 100))}
      panierOuvert={cache}
      ouvrirPanier={() => void navigate({ to: "/panier" })}
    />
  );
}
