import { phrasesWhatsapp } from "./phrases-whatsapp";
import { nomBulle } from "./barres-panier";
// Création d'une commande, côté serveur seulement. Le navigateur n'envoie que des identifiants,
// des quantités et ce que le client a écrit : prix, stock, pack, code promo et total se décident ici.
import type { Json } from "@/integrations/supabase/types";
import { clientServeur } from "@/lib/backend.server";
import { selonLangue, type Langue } from "@/lib/catalogue";
import { lireCatalogue, lireCategories } from "@/lib/catalogue.server";
import {
  codePostalBelge,
  MAX_PRECISION,
  MAX_PRENOM,
  langueValide,
  lienWhatsapp,
  messageCommande,
  nettoyerTexteClient,
  type RecapCommande,
} from "@/lib/commande";
import { calculerPanier, type CodePromo, type DemandePanier } from "@/lib/panier";
import { empreinte, lireArticles, lirePacksActifs, verifierCodePromo } from "@/lib/panier.server";

export type DemandeCommande = {
  cle: string;
  lignes: DemandePanier[];
  prenom: string;
  mode: "retrait" | "livraison";
  ville: string | null;
  codePostal?: string;
  precision: string;
  code: string | null;
  langue: string;
  /** Le total que le client voit sur son bouton, pour vérifier qu'il n'a pas changé. */
  totalCentimes: number;
  /** Champ piège : un vrai client le laisse vide. */
  piege: string;
};

export type ReponseCommande =
  | { etat: "ok"; numero: number; lien: string; recap: RecapCommande }
  /** Boutique fermée ou numéro WhatsApp pas encore réglé : rien n'est créé. */
  | { etat: "ferme" }
  | { etat: "trop" }
  | { etat: "code" }
  | { etat: "invalide" }
  | { etat: "epuise"; articles: { id: string; taille: string }[] }
  | { etat: "total"; totalCentimes: number; code: CodePromo | null };

const REPERE_NUMERO = "{numero}";

type Client = ReturnType<typeof clientServeur>;

async function numeroWhatsapp(client: Client): Promise<{ numero: string; ouverte: boolean }> {
  const { data, error } = await client
    .from("reglages")
    .select("numero_whatsapp, boutique_ouverte")
    .maybeSingle();
  if (error) throw new Error("Lecture des réglages impossible");
  return { numero: data?.numero_whatsapp ?? "", ouverte: data?.boutique_ouverte ?? true };
}

/** La commande déjà enregistrée avec cette clé, telle que la confirmation l'affiche ; null s'il n'y en a pas. */
async function commandeEnregistree(
  client: Client,
  cle: string,
): Promise<{ recap: RecapCommande; message: string } | null> {
  const { data, error } = await client
    .from("commandes")
    .select(
      "numero, mode, ville, code_postal, langue, pack_copie, code, remise_code, total, message, commande_articles(nom, reference, taille, prix_centimes, quantite, photo, ordre)",
    )
    .eq("cle_unique", cle)
    .maybeSingle();
  if (error) throw new Error("Lecture de la commande impossible");
  if (!data) return null;
  const langue = langueValide(data.langue);
  const [categories, villes] = await Promise.all([
    lireCategories(),
    data.ville
      ? client.from("villes_retrait").select("nom, nom_nl, nom_en").eq("nom", data.ville).limit(1)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const ville = villes.data?.[0];
  const packs = Array.isArray(data.pack_copie) ? data.pack_copie : [];
  return {
    message: data.message,
    recap: {
      numero: data.numero,
      langue,
      codePostal:data.mode==="livraison"?data.code_postal:null,
      mode: data.mode === "livraison" ? "livraison" : "retrait",
      ville: data.ville
        ? ville
          ? selonLangue(langue, ville.nom, ville.nom_nl, ville.nom_en)
          : data.ville
        : null,
      lignes: [...data.commande_articles]
        .sort((a, b) => a.ordre - b.ordre)
        .map((a) => {
          const genre =
            categories.find((c) => c.code === a.reference.split("-")[0]?.toLowerCase())
              ?.typeTaille ?? (a.taille === "UNIQUE" ? "unique" : "tailles");
          return {
            nom: a.nom,
            reference: a.reference,
            taille: genre === "unique" ? null : a.taille,
            genre,
            quantite: a.quantite,
            prixCentimes: a.prix_centimes,
            photo: a.photo,
          };
        }),
      packs: packs.flatMap((p) => {
        if (typeof p !== "object" || p === null || Array.isArray(p)) return [];
        const nom = p["nom"];
        const fois = p["fois"];
        const remise = p["remise_centimes"];
        return typeof nom === "string" && typeof fois === "number" && typeof remise === "number"
          ? [{ nom, fois, remiseCentimes: remise }]
          : [];
      }),
      code:
        data.code && data.remise_code > 0
          ? { code: data.code, remiseCentimes: data.remise_code }
          : null,
      totalCentimes: data.total,
    },
  };
}

async function reponseEnregistree(client: Client, cle: string): Promise<ReponseCommande | null> {
  const commande = await commandeEnregistree(client, cle);
  if (!commande) return null;
  const { numero } = await numeroWhatsapp(client);
  return {
    etat: "ok",
    numero: commande.recap.numero,
    lien: numero ? lienWhatsapp(numero, commande.message) : "",
    recap: commande.recap,
  };
}

/**
 * Crée la commande en `a_valider`. Le stock ne baisse pas ici : il baisse quand le propriétaire valide.
 * La même clé renvoie toujours la même commande, sans doublon.
 */
export async function creerCommande(
  demande: DemandeCommande,
  adresse: string,
): Promise<ReponseCommande> {
  if (demande.piege.trim() !== "" || (demande.mode==="livraison"&&!codePostalBelge.safeParse(demande.codePostal??"").success)) return { etat: "invalide" };
  const client = clientServeur();
  const deja = await reponseEnregistree(client, demande.cle);
  if (deja) return deja;

  const langue: Langue = langueValide(demande.langue);
  const [reglages, apparence, villes, articles, catalogue, categories] = await Promise.all([
    numeroWhatsapp(client),
    client
      .from("apparence")
      .select("retrait_actif, livraison_active, livraison_min_articles, message_debut_whatsapp, message_debut_whatsapp_nl, message_debut_whatsapp_en, message_fin_whatsapp, message_fin_whatsapp_nl, message_fin_whatsapp_en")
      .maybeSingle(),
    client.from("villes_retrait").select("id, nom, nom_nl, nom_en").eq("actif", true),
    lireArticles(demande.lignes),
    lireCatalogue(),
    lireCategories(),
  ]);
  if (apparence.error || villes.error) throw new Error("Lecture des réglages impossible");
  if (!reglages.ouverte || reglages.numero === "") return { etat: "ferme" };

  const prenom = nettoyerTexteClient(demande.prenom, MAX_PRENOM);
  const precision = nettoyerTexteClient(demande.precision, MAX_PRECISION);
  const doublon = demande.lignes.some(
    (l, rang) => demande.lignes.findIndex((x) => x.id === l.id && x.taille === l.taille) !== rang,
  );
  if (prenom === "" || demande.lignes.length === 0 || doublon) return { etat: "invalide" };
  const ville =
    demande.mode === "retrait" && (apparence.data?.retrait_actif ?? true)
      ? (villes.data ?? []).find((v) => v.id === demande.ville)
      : undefined;
  if (demande.mode === "retrait" ? !ville : !(apparence.data?.livraison_active ?? true))
    return { etat: "invalide" };

  // Stock et prix du moment. Un article caché, retiré ou sans assez de stock arrête tout.
  const epuises = demande.lignes.filter((l) => {
    const article = articles.find((a) => a.id === l.id);
    return (
      !article ||
      !catalogue.some((p) => p.id === l.id) ||
      (article.stocks[l.taille] ?? 0) < l.quantite
    );
  });
  if (epuises.length > 0)
    return { etat: "epuise", articles: epuises.map(({ id, taille }) => ({ id, taille })) };

  let code: CodePromo | null = null;
  if (demande.code) {
    const verification = await verifierCodePromo(demande.code, adresse);
    if (verification.etat !== "ok") return { etat: "code" };
    code = verification.code;
  }
  const packs = (await lirePacksActifs(catalogue)).map(p=>({...p,nom:nomBulle(p.reglagesBarre,langue,p.nom)}));
  const calcul = calculerPanier(demande.lignes, articles, packs, code);
  if (
    demande.mode === "livraison" &&
    calcul.pieces < Math.max(1, apparence.data?.livraison_min_articles ?? 2)
  ) {
    return { etat: "invalide" };
  }
  if (calcul.totalCentimes !== demande.totalCentimes) {
    return { etat: "total", totalCentimes: calcul.totalCentimes, code };
  }

  const copies = demande.lignes.map((l, ordre) => {
    const produit = catalogue.find((p) => p.id === l.id)!;
    const article = articles.find((a) => a.id === l.id)!;
    const sansTaille =
      categories.find((c) => c.id === produit.categorieId)?.typeTaille === "unique";
    return {
      ordre,
      produit_id: l.id,
      nom: produit.nom,
      reference: produit.reference,
      taille: l.taille,
      prix_centimes: article.prixCentimes,
      quantite: l.quantite,
      photo: produit.photo,
      sansTaille,
    };
  });
  // Un code qui n'apporte aucune remise (non cumulable avec le pack) n'est ni noté ni compté.
  const codeUtilise =
    code && calcul.code && !calcul.code.refuse && calcul.code.remiseCentimes > 0 ? code : null;
  const message = messageCommande({
    langue,
    numero: REPERE_NUMERO,
    prenom,
    mode: demande.mode,
    codePostal:demande.mode==="livraison"?demande.codePostal??null:null,
    ville: ville ? selonLangue(langue, ville.nom, ville.nom_nl, ville.nom_en) : null,
    lignes: copies.map((c) => ({
      quantite: c.quantite,
      nom: c.nom,
      taille: c.sansTaille ? null : c.taille,
      prixCentimes: c.prix_centimes * c.quantite,
      reference: c.reference,
    })),
    packs: calcul.packs,
    code: codeUtilise
      ? { code: codeUtilise.code, remiseCentimes: calcul.code?.remiseCentimes ?? 0 }
      : null,
    totalCentimes: calcul.totalCentimes,
    precision,
    ...phrasesWhatsapp(apparence.data??{},langue),
  });
  const commande: Json = {
    prenom,
    mode: demande.mode,
    code_postal:demande.mode==="livraison"?demande.codePostal??null:null,
    ville: ville?.nom ?? "",
    ville_id: ville?.id ?? null,
    precision,
    langue,
    sous_total: calcul.sousTotalCentimes,
    remise_pack: calcul.remisePackCentimes,
    // Ces règles sont revérifiées en base pendant l'enregistrement.
    packs_verifies: [...packs]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((p) => ({
        id: p.id,
        prix_centimes: p.prixCentimes,
        lignes: p.lignes.map((l) => ({
          categorie_id: l.categorieId,
          quantite: l.quantite,
          produits: l.produits,
        })),
      })),
    // Règles de tous les packs actifs du moment : elles servent si le propriétaire modifie la commande.
    packs_regles: packs.map((p) => ({
      id: p.id,
      nom: p.nom,
      prix_centimes: p.prixCentimes,
      lignes: p.lignes.map((l) => ({
        categorie_id: l.categorieId,
        quantite: l.quantite,
        produits: l.produits,
      })),
    })),
    // Copie des règles du pack au moment de la commande.
    pack_copie: calcul.packs.map((obtenu) => {
      const pack = packs.find((p) => p.id === obtenu.id);
      return {
        id: obtenu.id,
        nom: obtenu.nom,
        fois: obtenu.fois,
        remise_centimes: obtenu.remiseCentimes,
        prix_centimes: pack?.prixCentimes ?? 0,
        lignes: (pack?.lignes ?? []).map((l) => ({
          categorie_id: l.categorieId,
          quantite: l.quantite,
          produits: l.produits,
        })),
      };
    }),
    code: codeUtilise?.code ?? "",
    code_copie: codeUtilise
      ? {
          code: codeUtilise.code,
          type: codeUtilise.type,
          valeur: codeUtilise.valeur,
          cumul_pack: codeUtilise.cumulPack,
        }
      : null,
    remise_code: codeUtilise ? (calcul.code?.remiseCentimes ?? 0) : 0,
    total: calcul.totalCentimes,
  };
  const { data, error } = await client.rpc("creer_commande", {
    p_cle: demande.cle,
    p_origine: await empreinte(adresse, "commandes"),
    p_commande: commande,
    p_articles: copies.map(({ sansTaille: _, ...copie }) => copie),
    p_message: message,
  });
  if (error) throw new Error("Enregistrement de la commande impossible");
  const etat = data?.[0]?.etat;
  if (etat === "ok") {
    const reponse = await reponseEnregistree(client, demande.cle);
    if (!reponse) throw new Error("Commande introuvable après son enregistrement");
    return reponse;
  }
  if (etat === "ferme" || etat === "trop" || etat === "code" || etat === "invalide")
    return { etat };
  if (etat === "change") {
    // Les règles ou un prix ont changé pendant la copie : recalculer avant le deuxième toucher.
    const [frais, catalogueFrais] = await Promise.all([
      lireArticles(demande.lignes),
      lireCatalogue(),
    ]);
    const packsFrais = await lirePacksActifs(catalogueFrais);
    return {
      etat: "total",
      totalCentimes: calculerPanier(demande.lignes, frais, packsFrais, code).totalCentimes,
      code,
    };
  }
  // Le stock ou un prix a bougé pendant l'envoi : rien n'est créé, le client relit son panier.
  return { etat: "epuise", articles: [] };
}

/** « Rouvrir WhatsApp » : le message de la commande, vers le numéro du moment. Vide si rien n'est possible. */
export async function lireLienCommande(cle: string): Promise<string> {
  const client = clientServeur();
  const [commande, reglages] = await Promise.all([
    client.from("commandes").select("message").eq("cle_unique", cle).maybeSingle(),
    numeroWhatsapp(client),
  ]);
  if (commande.error) throw new Error("Lecture de la commande impossible");
  if (!commande.data || reglages.numero === "") return "";
  return lienWhatsapp(reglages.numero, commande.data.message);
}
