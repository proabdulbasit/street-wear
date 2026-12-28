import {nomProduit,identiteValide} from "./nom-produit";
// Écritures du propriétaire sur les produits et le stock, côté serveur seulement. Chaque appel vérifie
// le compte, puis passe par une fonction de la base qui revérifie et fait tout en une seule opération.
import { clientServeur } from "@/lib/backend.server";
import { lireConflits, type ConflitStock, type LigneStock, type Manque } from "@/lib/produits";

function texte(valeur: unknown): string {
  return typeof valeur === "string" ? valeur : "";
}

function objet(valeur: unknown): Record<string, unknown> {
  return valeur && typeof valeur === "object" && !Array.isArray(valeur)
    ? (valeur as Record<string, unknown>)
    : {};
}

function liste(valeur: unknown): Record<string, unknown>[] {
  return Array.isArray(valeur) ? valeur.map(objet) : [];
}

function versStocks(valeur: unknown): Record<string, number> {
  const stocks: Record<string, number> = {};
  for (const [taille, quantite] of Object.entries(objet(valeur))) {
    if (typeof quantite === "number") stocks[taille] = quantite;
  }
  return stocks;
}

type Refus = { etat: "absent" | "invalide" | "interdit" };
const REFUS = ["absent", "invalide", "interdit"] as const;

function refus(etat: string | undefined): Refus {
  const connu = REFUS.find((e) => e === etat);
  if (!connu) throw new Error("Enregistrement impossible");
  return { etat: connu };
}

export type ReponseStock =
  | { etat: "ok"; stocks: Record<string, number> }
  | { etat: "conflit"; conflits: ConflitStock[] }
  | Refus;

/** Stock d'un produit : refusé si une taille a changé depuis la lecture, rien n'est alors écrit. */
export async function enregistrerStock(
  admin: string,
  produitId: string,
  lignes: LigneStock[],
): Promise<ReponseStock> {
  const { data, error } = await clientServeur().rpc("stock_enregistrer", {
    p_admin: admin,
    p_produit: produitId,
    p_lignes: lignes,
  });
  if (error) throw new Error("Enregistrement du stock impossible");
  const ligne = data?.[0];
  if (ligne?.etat === "ok") return { etat: "ok", stocks: versStocks(ligne.detail) };
  if (ligne?.etat === "conflit") return { etat: "conflit", conflits: lireConflits(ligne.detail) };
  return refus(ligne?.etat);
}

export type DemandeFiche = {
  id: string | null;
  nom: string;
  marqueId: string|null;
  categorieId: string;
  modele: string;
  prixCentimes: number;
  conseil: string;
  conseilNl?: string | undefined;
  conseilEn?: string | undefined;
  visible: boolean;
  photos: { chemin: string; affichage: "remplir" | "entiere" }[];
  stocks: LigneStock[];
  /** Vrai seulement après la confirmation du propriétaire : le stock des tailles disparues est retiré. */
  retirerTailles: boolean;
  tailles: string[];
};

export type ReponseFiche =
  | { etat: "ok"; id: string; visible: boolean; manque: Manque[]; retirees: string[] }
  | { etat: "conflit"; conflits: ConflitStock[] }
  | { etat: "categorie"; tailles: { taille: string; quantite: number }[] }
  | { etat: "commande" }
  | Refus;

/** Fiche complète : champs, photos et stock en une seule opération. Incomplet : enregistré, mais caché. */
export async function enregistrerFiche(admin: string, d: DemandeFiche): Promise<ReponseFiche> {
  const client=clientServeur();
  const {data:categorie,error:ec}=await client.from("categories").select("type_taille").eq("id",d.categorieId).single();
  if(ec||!identiteValide({modele:d.modele,marqueId:d.marqueId,chaussure:categorie.type_taille==="pointures"}))return {etat:"invalide"};
  const {data:marque}=d.marqueId?await client.from("marques").select("nom").eq("id",d.marqueId).single():{data:null};
  if(d.marqueId&&!marque)return {etat:"invalide"};
  const { data, error } = await client.rpc("produit_enregistrer", {
    p_admin: admin,
    // La base attend « null » pour un nouveau produit.
    p_id: d.id as string,
    p_champs: {
      nom: nomProduit({modele:d.modele,marque}),
      marque_id:d.marqueId,
      categorie_id: d.categorieId,
      modele: d.modele,
      prix_centimes: d.prixCentimes,
      conseil_pointure: d.conseil,
      ...(d.conseilNl!==undefined?{conseil_pointure_nl:d.conseilNl}:{}),
      ...(d.conseilEn!==undefined?{conseil_pointure_en:d.conseilEn}:{}),
      visible: d.visible,
      tailles: d.tailles,
    },
    p_photos: d.photos,
    p_stocks: d.stocks,
    p_retirer_tailles: d.retirerTailles,
  });
  if (error) throw new Error("Enregistrement du produit impossible");
  const ligne = data?.[0];
  if (ligne?.etat === "ok" && ligne.id) {
    const detail = objet(ligne.detail);
    const manque = Array.isArray(detail["manque"]) ? detail["manque"] : [];
    const retirees = Array.isArray(detail["retirees"]) ? detail["retirees"] : [];
    return {
      etat: "ok",
      id: ligne.id,
      visible: detail["visible"] === true,
      manque: manque.filter((m): m is Manque => m === "photo" || m === "prix" || m === "titre"),
      retirees: retirees.filter((c): c is string => typeof c === "string"),
    };
  }
  if (ligne?.etat === "conflit") return { etat: "conflit", conflits: lireConflits(ligne.detail) };
  if (ligne?.etat === "categorie") {
    return {
      etat: "categorie",
      tailles: liste(ligne.detail).map((t) => ({
        taille: texte(t["taille"]),
        quantite: typeof t["quantite"] === "number" ? t["quantite"] : 0,
      })),
    };
  }
  if (ligne?.etat === "commande") return { etat: "commande" };
  return refus(ligne?.etat);
}

export type ReponseTaille =
  | { etat: "ok"; tailles: string[]; stocks: Record<string, number> }
  | { etat: "conflit"; conflits: ConflitStock[] }
  | { etat: "commande"; numeros: number[] }
  | { etat: "doublon" | "derniere" }
  | Refus;

export async function modifierTaille(
  admin: string,
  demande: { produitId: string; action: "ajouter" | "supprimer"; taille: string; attendu: number },
): Promise<ReponseTaille> {
  const { data, error } = await clientServeur().rpc("produit_taille_modifier", {
    p_admin: admin,
    p_produit: demande.produitId,
    p_action: demande.action,
    p_taille: demande.taille,
    p_attendu: demande.attendu,
  });
  if (error) throw new Error("Modification de la taille impossible");
  const ligne = data?.[0];
  if (ligne?.etat === "ok") {
    const detail = objet(ligne.detail);
    return {
      etat: "ok",
      tailles: Array.isArray(detail["tailles"])
        ? detail["tailles"].filter((t): t is string => typeof t === "string")
        : [],
      stocks: versStocks(detail["stocks"]),
    };
  }
  if (ligne?.etat === "conflit") return { etat: "conflit", conflits: lireConflits([ligne.detail]) };
  if (ligne?.etat === "commande") {
    return { etat: "commande", numeros: Array.isArray(ligne.detail) ? ligne.detail.filter((n): n is number => typeof n === "number") : [] };
  }
  if (ligne?.etat === "doublon" || ligne?.etat === "derniere") return { etat: ligne.etat };
  return refus(ligne?.etat);
}

export type DemandeLot =
  | { action: "cacher" | "afficher"; ids: string[] }
  | { action: "prix"; lignes: { id: string; ancien: number; nouveau: number }[] };

export type ReponseLot =
  | { etat: "ok"; nombre: number }
  /** Rien n'a été changé : ces produits sont incomplets, ou leur prix a changé entre-temps. */
  | { etat: "incomplet" | "change"; produits: { nom: string; reference: string }[] }
  | Refus;

/** Plusieurs produits à la fois : l'opération passe pour tous ou pour aucun. */
export async function appliquerLot(admin: string, d: DemandeLot): Promise<ReponseLot> {
  const { data, error } = await clientServeur().rpc("produits_lot", {
    p_admin: admin,
    p_action: d.action,
    p_lignes: d.action === "prix" ? d.lignes : d.ids.map((id) => ({ id })),
  });
  if (error) throw new Error("Changement impossible");
  const ligne = data?.[0];
  if (ligne?.etat === "ok") {
    return { etat: "ok", nombre: typeof ligne.detail === "number" ? ligne.detail : 0 };
  }
  if (ligne?.etat === "incomplet" || ligne?.etat === "change") {
    return {
      etat: ligne.etat,
      produits: liste(ligne.detail).map((p) => ({
        nom: texte(p["nom"]),
        reference: texte(p["reference"]),
      })),
    };
  }
  return refus(ligne?.etat);
}

export type ReponseSuppression = { etat: "ok"; chemins: string[] } | Refus;

/** Supprime le produit ; renvoie ses photos, que le panel retire ensuite si plus rien ne les utilise. */
export async function supprimerProduit(admin: string, id: string): Promise<ReponseSuppression> {
  const { data, error } = await clientServeur().rpc("produit_supprimer", {
    p_admin: admin,
    p_id: id,
  });
  if (error) throw new Error("Suppression impossible");
  const ligne = data?.[0];
  if (ligne?.etat === "ok") return { etat: "ok", chemins: ligne.chemins ?? [] };
  return refus(ligne?.etat);
}

export async function completerIdentites(admin:string,lignes:{id:string;marqueId:string|null;modele:string}[]){const {data,error}=await clientServeur().rpc("produits_identite",{p_admin:admin,p_lignes:lignes.map(l=>({id:l.id,marque_id:l.marqueId,modele:l.modele}))});if(error)throw new Error("Identités non enregistrées : vérifie marque et modèle.");return data;}
