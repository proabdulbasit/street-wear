import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

import { chargerCatalogue, chargerSite } from "@/lib/catalogue.functions";

import { chargerAccueil } from "@/lib/accueil.functions";
import { LANGUE_DEPART } from "@/lib/catalogue";
import type { DemandePanier } from "@/lib/panier";
import { etatPanier, facettesChoix, ficheProduit, listerChoix } from "@/lib/panier.functions";

export const requeteSite = queryOptions({
  queryKey: ["site"],
  queryFn: () => chargerSite(),
  staleTime: 0,
    refetchOnMount: false,
});

/** Tout le catalogue public, une seule fois : catégories, filtres et recherche se calculent dessus. */
export const requeteCatalogue = queryOptions({
  queryKey: ["catalogue", "tout"],
  queryFn: () => chargerCatalogue(),
  staleTime: 30_000,
});

/** Fiche d'un produit : toujours relue à l'ouverture, pour voir le stock du moment. */
export const requeteFiche = (reference: string,langue:"fr"|"nl"|"en"=LANGUE_DEPART) =>
  queryOptions({
    queryKey: ["fiche", reference,langue],
    queryFn: () => ficheProduit({ data: { reference,langue } }),
    staleTime: 0,
  });

export const requeteAccueil = queryOptions({
  queryKey: ["accueil"],
  queryFn: () => chargerAccueil(),
  // Chaque ouverture relit les réglages : le panel ne demande jamais de republier.
  staleTime: 0,
  refetchOnMount: "always",
});

/** Page du panier. `ids` rappelle les produits demandés : un produit absent de la réponse a été retiré ou vendu. */
export const requeteEtatPanier = (lignes: DemandePanier[]) =>
  queryOptions({
    queryKey: ["panier", "etat", lignes.map((l) => `${l.id}:${l.taille}:${l.quantite}`).join("|")],
    queryFn: async () => ({ ...(await etatPanier({ data: { lignes } })), ids: lignes.map((l) => l.id) }),
    staleTime: 0,
  });

export type DemandeChoix = { cat: string; t: string; m: string; pack?: string; ligne?: number };

export const requeteChoix = (demande: DemandeChoix) =>
  infiniteQueryOptions({
    queryKey: ["choix", "liste", demande.cat, demande.t, demande.m, demande.pack ?? "", demande.ligne ?? -1],
    queryFn: ({ pageParam }) => listerChoix({ data: { ...demande, page: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (derniere) => derniere.suivante,
    staleTime: 0,
  });

export const requeteFacettesChoix = (demande: Omit<DemandeChoix, "t" | "m">) =>
  queryOptions({
    queryKey: ["choix", "facettes", demande.cat, demande.pack ?? "", demande.ligne ?? -1],
    queryFn: () => facettesChoix({ data: { ...demande, t: "", m: "" } }),
    staleTime: 0,
    refetchOnMount: "always",
  });
