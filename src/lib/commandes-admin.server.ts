import {nomProduit} from "./nom-produit";
// Actions du propriétaire sur les commandes, côté serveur seulement. Chaque appel vérifie le compte
// (jeton + table `admins`), puis passe par une fonction de la base qui revérifie et fait tout en une opération.
import { getRequestHeader } from "@tanstack/react-start/server";

import { clientServeur, idAdmin } from "@/lib/backend.server";
import {
  copieDesPacks,
  lireCode,
  lireManques,
  lireRegles,
  recalculerCommande,
  type ActionCommande,
  type ManqueStock,
} from "@/lib/commandes-admin";

/** Le compte admin qui fait l'appel ; null si le jeton manque, est faux, ou si le compte n'est pas admin. */
export async function adminDeLaRequete(): Promise<string | null> {
  const entete = getRequestHeader("authorization") ?? "";
  const jeton = entete.startsWith("Bearer ") ? entete.slice(7).trim() : "";
  return jeton ? idAdmin(jeton) : null;
}

export type ReponseStatut = {
  etat: "ok" | "deja" | "stock" | "refuse" | "tard" | "absente" | "interdit";
  statut: string | null;
  manques: ManqueStock[];
};

const ETATS_STATUT = ["ok", "deja", "stock", "refuse", "tard", "absente", "interdit"] as const;

export async function changerStatut(
  admin: string,
  id: string,
  action: ActionCommande,
): Promise<ReponseStatut> {
  const { data, error } = await clientServeur().rpc("commande_statut", {
    p_admin: admin,
    p_id: id,
    p_action: action,
  });
  if (error) throw new Error("Changement de statut impossible");
  const ligne = data?.[0];
  const etat = ETATS_STATUT.find((e) => e === ligne?.etat);
  if (!ligne || !etat) throw new Error("Changement de statut impossible");
  return { etat, statut: ligne.nouveau_statut, manques: lireManques(ligne.manques) };
}

export type DemandeModification = {
  id: string;
  version: number;
  /** `ligneId` : un article déjà dans la commande ; sinon `produitId` : un article ajouté. */
  lignes: { ligneId: string | null; produitId: string | null; taille: string; quantite: number }[];
  /** Le nouveau total affiché au propriétaire avant d'enregistrer. */
  totalCentimes: number;
};

export type ReponseModification =
  | { etat: "ok" }
  | { etat: "total"; totalCentimes: number }
  | { etat: "stock"; manques: ManqueStock[] }
  | { etat: "conflit" | "refuse" | "invalide" | "absente" | "interdit" };

export async function modifierCommande(
  admin: string,
  demande: DemandeModification,
): Promise<ReponseModification> {
  const client = clientServeur();
  const { data: commande, error } = await client
    .from("commandes")
    .select(
      "id, version, packs_regles, pack_copie, code_copie, commande_articles(id, produit_id, reference, prix_centimes, ordre)",
    )
    .eq("id", demande.id)
    .maybeSingle();
  if (error) throw new Error("Lecture de la commande impossible");
  if (!commande) return { etat: "absente" };
  if (commande.version !== demande.version) return { etat: "conflit" };

  const anciens = [...commande.commande_articles].sort((a, b) => a.ordre - b.ordre);
  const ajoutes = demande.lignes.flatMap((l) =>
    l.ligneId === null && l.produitId ? [l.produitId] : [],
  );
  const connus = anciens.flatMap((a) => (a.produit_id ? [a.produit_id] : []));
  const identifiants = [...new Set([...ajoutes, ...connus])];
  const [produits, categories] = await Promise.all([
    identifiants.length > 0
      ? client.from("produits").select("id, categorie_id, prix_centimes,nom,modele,marques(nom),categories(type_taille)").in("id", identifiants)
      : Promise.resolve({ data: [], error: null }),
    client.from("categories").select("id, prefixe"),
  ]);
  if (produits.error || categories.error) throw new Error("Lecture des produits impossible");

  const lignes = [];
  for (const ligne of demande.lignes) {
    if (ligne.ligneId !== null) {
      const ancien = anciens.find((a) => a.id === ligne.ligneId);
      if (!ancien) return { etat: "conflit" };
      const produit = produits.data?.find((p) => p.id === ancien.produit_id);
      // Produit supprimé depuis : sa catégorie se retrouve par le préfixe de sa référence.
      const categorieId =
        produit?.categorie_id ??
        categories.data?.find((c) => c.prefixe === ancien.reference.split("-")[0])?.id ??
        null;
      lignes.push({
        produitId: ancien.produit_id,
        categorieId,
        prixCentimes: ancien.prix_centimes,
        quantite: ligne.quantite,
      });
    } else {
      const produit = produits.data?.find((p) => p.id === ligne.produitId);
      if (!produit) return { etat: "invalide" };
      // Un produit déjà dans la commande garde le prix de la commande.
      const meme = anciens.find((a) => a.produit_id === produit.id);
      lignes.push({
        produitId: produit.id,
        categorieId: produit.categorie_id,
        prixCentimes: meme?.prix_centimes ?? produit.prix_centimes,
        quantite: ligne.quantite,
      });
    }
  }

  const regles = lireRegles(commande.packs_regles, commande.pack_copie);
  const calcul = recalculerCommande(lignes, regles, lireCode(commande.code_copie));
  if (calcul.totalCentimes !== demande.totalCentimes) {
    return { etat: "total", totalCentimes: calcul.totalCentimes };
  }

  const reponse = await client.rpc("commande_modifier", {
    p_admin: admin,
    p_id: demande.id,
    p_version: demande.version,
    p_articles: demande.lignes.map((l, ordre) => ({
      ligne_id: l.ligneId,
      ...(l.ligneId===null?{nom:(()=>{const p=produits.data?.find(p=>p.id===l.produitId);return p?nomProduit({nom:p.nom,modele:p.modele,marque:p.marques,chaussure:p.categories.type_taille==="pointures"}):"";})()}:{}),
      produit_id: l.ligneId === null ? l.produitId : null,
      taille: l.taille,
      quantite: l.quantite,
      ordre,
    })),
    p_calcul: {
      sous_total: calcul.sousTotalCentimes,
      remise_pack: calcul.remisePackCentimes,
      remise_code: calcul.remiseCodeCentimes,
      pack_copie: copieDesPacks(calcul, regles),
    },
  });
  if (reponse.error) throw new Error("Enregistrement de la commande impossible");
  const ligne = reponse.data?.[0];
  switch (ligne?.etat) {
    case "ok":
      return { etat: "ok" };
    case "stock":
      return { etat: "stock", manques: lireManques(ligne.manques) };
    // Un prix a bougé entre le calcul et l'enregistrement : le panel relit la commande.
    case "change":
    case "conflit":
      return { etat: "conflit" };
    case "refuse":
    case "invalide":
    case "absente":
    case "interdit":
      return { etat: ligne.etat };
    default:
      throw new Error("Enregistrement de la commande impossible");
  }
}

/** Efface définitivement. Renvoie le nombre de commandes effacées ; null si le compte n'est pas admin. */
export async function supprimerCommandes(admin: string, ids: string[]): Promise<number | null> {
  const { data, error } = await clientServeur().rpc("commandes_supprimer", {
    p_admin: admin,
    p_ids: ids,
  });
  if (error || typeof data !== "number") throw new Error("Suppression impossible");
  return data < 0 ? null : data;
}
