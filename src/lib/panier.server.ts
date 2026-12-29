import {nomProduit} from "./nom-produit";
import { lireReglagesBarre } from "./barres-panier";
// Lectures de la fiche produit et du panier, côté serveur seulement.
import { ligneRestreinte, type EnStock } from "./promos";
import { largeursPhoto, nomFichier, CHEMIN_PHOTO_VALIDE } from "@/lib/photos";
import { clientServeur } from "@/lib/backend.server";
import { remiseExemple } from "@/lib/accueil";
import {
  categorieParCode,
  facettesDe,
  filtrerCatalogue,
  LANGUE_DEPART,
  pageDe,
  type Facettes,
  type FichePublique,
  type LigneCatalogue,
  type PageCatalogue,
} from "@/lib/catalogue";
import { lireCatalogue, lireCategories } from "@/lib/catalogue.server";
import {
  calculerPanier,
  resumerPanier,
  type ArticlePublic,
  type CalculPanier,
  type CodePromo,
  type DemandePanier,
  type PackActif,
  type ResumePanier,
} from "@/lib/panier";

/** Fiche d'un produit visible et encore en stock ; null s'il est caché, épuisé ou si la boutique est fermée. */
export async function lireFiche(reference: string, langue:"fr"|"nl"|"en"=LANGUE_DEPART): Promise<FichePublique | null> {
  const client = clientServeur();
  // Un seul aller-retour : la fiche publique et l'identité du produit partent ensemble.
  const [lecture, lectureIdentite] = await Promise.all([
    client.rpc("fiche_publique", { p_reference: reference }),
    client
      .from("produits")
      .select("nom,modele,conseil_pointure_nl,conseil_pointure_en,marques(nom),categories(type_taille)")
      .eq("reference", reference)
      .maybeSingle(),
  ]);
  if (lecture.error) throw new Error("Lecture du produit impossible");
  const p = lecture.data?.[0];
  if (!p) return null;
  const identite = lectureIdentite.data;
  if (lectureIdentite.error || !identite) throw new Error("Lecture du produit impossible");
  let conseil=p.conseil||null;
  if(langue!=="fr")conseil=(langue==='nl'?identite.conseil_pointure_nl:identite.conseil_pointure_en)?.trim()||conseil;
  const quantites = p.quantites ?? [];
  return {
    id: p.id,
    reference: p.reference,
    nom: nomProduit({nom:p.nom,modele:identite.modele,marque:identite.marques,chaussure:identite.categories.type_taille==="pointures"}),
    categorieId: p.categorie_id,
    prixCentimes: p.prix_centimes,
    conseil,
    photos: (p.photos ?? []).filter((chemin) => CHEMIN_PHOTO_VALIDE.test(chemin)),
    photosEntieres: (p.photos ?? []).filter(
      (chemin, rang) => CHEMIN_PHOTO_VALIDE.test(chemin) && p.photos_entieres?.[rang] === true,
    ),
    tailles: (p.tailles ?? []).map((taille, rang) => ({
      taille,
      disponible: quantites[rang] ?? 0,
    })),
  };
}

/**
 * Packs en cours (actifs, dans leurs dates). Avec le catalogue, on sait en plus si chaque ligne
 * a encore un produit en stock et combien le pack fait économiser avec les prix du moment.
 */
export async function lirePacksActifs(catalogue?: readonly LigneCatalogue[]): Promise<PackActif[]> {
  const { data, error } = await clientServeur()
    .from("packs")
    .select(
      "id, nom, accroche, prix_centimes, debut, fin, afficher_panier, reglages_barre, pack_lignes(id, categorie_id, quantite, produits_autorises, ordre)",
    )
    .eq("actif", true)
    .order("ordre");
  if (error) throw new Error("Lecture des packs impossible");
  const maintenant = Date.now();
  return (data ?? [])
    .filter(
      (pack) =>
        (!pack.debut || Date.parse(pack.debut) <= maintenant) &&
        (!pack.fin || Date.parse(pack.fin) > maintenant),
    )
    .map((pack) => {
      const lignes = [...pack.pack_lignes]
        .sort((a, b) => a.ordre - b.ordre || a.id.localeCompare(b.id))
        .map((ligne) => ({
          categorieId: ligne.categorie_id,
          quantite: ligne.quantite,
          produits: ligne.produits_autorises,
          restreint: ligne.produits_autorises.length > 0,
          enStock:
            !catalogue ||
            catalogue.some(
              (p) =>
                p.categorieId === ligne.categorie_id &&
                (ligne.produits_autorises.length === 0 || ligne.produits_autorises.includes(p.id)),
            ),
        }));
      return {
        id: pack.id,
        nom: pack.nom,
        accroche: pack.accroche,
        prixCentimes: pack.prix_centimes,
        afficher: pack.afficher_panier,
        reglagesBarre: lireReglagesBarre(pack.reglages_barre),
        economie: catalogue ? remiseExemple(lignes, catalogue, pack.prix_centimes) : null,
        lignes,
      };
    });
}

export async function lireArticles(demandes: readonly DemandePanier[]): Promise<ArticlePublic[]> {
  const identifiants = [...new Set(demandes.map((d) => d.id))];
  if (identifiants.length === 0) return [];
  const { data, error } = await clientServeur().rpc("articles_publics", {
    p_produits: identifiants,
  });
  if (error) throw new Error("Lecture du panier impossible");
  return (data ?? []).map((a) => {
    const stocks: Record<string, number> = {};
    (a.tailles ?? []).forEach((taille, rang) => {
      stocks[taille] = a.quantites?.[rang] ?? 0;
    });
    return { id: a.id, categorieId: a.categorie_id, prixCentimes: a.prix_centimes, stocks };
  });
}

/** Nombre de pièces, montant (remise des packs déduite) et avancement du pack, calculés avec les prix du serveur. */
export async function lireResumePanier(
  demandes: DemandePanier[],
  packVoulu?: string,
): Promise<ResumePanier> {
  if (demandes.length === 0) {
    if (!packVoulu) return { pieces: 0, totalCentimes: 0, pack: null };
    return resumerPanier([], [], await lirePacksActifs(), packVoulu);
  }
  const [articles, packs] = await Promise.all([lireArticles(demandes), lirePacksActifs()]);
  return resumerPanier(demandes, articles, packs, packVoulu);
}

/** Tout ce que la page du panier affiche : prix et stock du moment, packs, retrait, livraison et calcul du serveur. */
export type EtatPanier = {
  noms?:Record<string,string>;
  articles: ArticlePublic[];
  packs: PackActif[];
  stock: EnStock[];
  /** Villes de retrait actives ; vide si le retrait est coupé. */
  villes: { id: string; nom: string; nomNl: string; nomEn: string }[];
  livraison: { active: boolean; minimum: number };
  calcul: CalculPanier;
};

export async function lireEtatPanier(demandes: DemandePanier[]): Promise<EtatPanier> {
  const client = clientServeur();
  const [articles, catalogue, apparence, villes] = await Promise.all([
    lireArticles(demandes),
    lireCatalogue(),
    client
      .from("apparence")
      .select("retrait_actif, livraison_active, livraison_min_articles")
      .maybeSingle(),
    client
      .from("villes_retrait")
      .select("id, nom, nom_nl, nom_en")
      .eq("actif", true)
      .order("ordre")
      .order("nom"),
  ]);
  if (apparence.error || villes.error) throw new Error("Lecture du panier impossible");
  const visibles = new Set(catalogue.map((p) => p.id));
  // Un produit caché ne sort jamais du serveur, même comme simple identifiant dans un pack.
  const packs = (await lirePacksActifs(catalogue)).map((pack) => ({
    ...pack,
    lignes: pack.lignes.map((ligne) => ({
      ...ligne,
      produits: ligne.produits.filter((id) => visibles.has(id)),
    })),
  }));
  // Quelques photos publiques suffisent aux ronds ; les quantités restent plafonnées.
  const quelques: LigneCatalogue[]=[];
  const besoin=new Map<string,number>();
  for(const pack of packs)for(const l of pack.lignes)besoin.set(l.categorieId,Math.max(besoin.get(l.categorieId)??0,l.quantite));
  const requis=new Set(packs.flatMap(p=>p.lignes.filter(l=>l.restreint).flatMap(l=>l.produits)));
  for(const p of [...catalogue].sort((a,b)=>b.prixCentimes-a.prixCentimes))if(p.photo&&(requis.has(p.id)||demandes.some(d=>d.id===p.id)||quelques.filter(x=>x.categorieId===p.categorieId&&!demandes.some(d=>d.id===x.id)).length<(besoin.get(p.categorieId)??0)))quelques.push(p);
  const disponibles=await lireArticles(quelques.map(p=>({id:p.id,taille:"",quantite:1})));
  const stock:EnStock[]=quelques.flatMap(p=>{const a=disponibles.find(a=>a.id===p.id);if(!a||!p.photo)return [];return [{id:p.id,categorieId:p.categorieId,prix:a.prixCentimes,photo:`/images/p/${nomFichier(p.photo,largeursPhoto(p.photo)[0]??600)}`,quantite:Math.min(10,Math.max(0,Object.values(a.stocks).reduce((s,n)=>s+n,0)-demandes.filter(d=>d.id===p.id).reduce((s,d)=>s+d.quantite,0)))}];});
  return {
    noms:Object.fromEntries(catalogue.map(p=>[p.id,p.nom])),
    articles,
    packs,
    stock,
    villes:
      (apparence.data?.retrait_actif ?? true)
        ? (villes.data ?? []).map((v) => ({
            id: v.id,
            nom: v.nom,
            nomNl: v.nom_nl,
            nomEn: v.nom_en,
          }))
        : [],
    livraison: {
      active: apparence.data?.livraison_active ?? true,
      minimum: Math.max(1, apparence.data?.livraison_min_articles ?? 2),
    },
    calcul: calculerPanier(demandes, articles, packs),
  };
}

export type ChoixDemande = { cat: string; t: string; m: string; pack?: string; ligne?: number };

/** Produits en stock d'une catégorie ; pour une ligne de pack limitée à quelques produits, seulement ceux-là. */
async function lignesDuChoix(demande: ChoixDemande, filtrer: boolean) {
  const [catalogue, categories] = await Promise.all([lireCatalogue(), lireCategories()]);
  let lignes = filtrer
    ? filtrerCatalogue(catalogue, categories, {
        cat: demande.cat,
        t: demande.t ? [demande.t] : [],
        m: demande.m ? [demande.m] : [],
      })
    : catalogue;
  if (demande.pack !== undefined && demande.ligne !== undefined) {
    const ligne = (await lirePacksActifs()).find((p) => p.id === demande.pack)?.lignes[demande.ligne];
    if (ligne && ligneRestreinte(ligne)) lignes = lignes.filter((p) => ligne.produits.includes(p.id));
  }
  return { lignes, categories };
}

export async function lireChoix(demande: ChoixDemande, page: number): Promise<PageCatalogue> {
  const { lignes, categories } = await lignesDuChoix(demande, true);
  return pageDe(lignes, categories, page);
}

export async function lireFacettesChoix(demande: ChoixDemande): Promise<Facettes> {
  const { lignes, categories } = await lignesDuChoix(demande, false);
  return facettesDe(lignes, categorieParCode(categories, demande.cat));
}

export type ReponseCode = { etat: "ok"; code: CodePromo } | { etat: "inconnu" } | { etat: "trop" };

/** Empreinte de l'adresse du visiteur, faite avec une clé secrète du serveur : l'adresse n'est jamais enregistrée. */
export async function empreinte(adresse: string, usage = "essais-code"): Promise<string> {
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Variable du serveur absente : SUPABASE_SERVICE_ROLE_KEY");
  const texte = new TextEncoder();
  const cle = await crypto.subtle.importKey(
    "raw",
    texte.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", cle, texte.encode(`${usage}:${adresse}`));
  return Array.from(new Uint8Array(signature), (o) => o.toString(16).padStart(2, "0")).join("");
}

/**
 * Vérifie un code promo. Les essais ratés sont comptés dans la base (8 par quart d'heure et par visiteur) ;
 * la liste des codes ne sort jamais du serveur.
 */
export async function verifierCodePromo(saisie: string, adresse: string): Promise<ReponseCode> {
  const code = saisie.trim().toUpperCase();
  const { data, error } = await clientServeur().rpc("essai_code_promo", {
    p_origine: await empreinte(adresse),
    // Un texte qui ne peut pas être un code compte quand même comme un essai raté.
    p_code: /^[A-Z0-9]{3,20}$/.test(code) ? code : "",
  });
  if (error) throw new Error("Vérification du code impossible");
  const reponse = data?.[0];
  if (reponse?.etat === "trop") return { etat: "trop" };
  if (reponse?.etat !== "ok" || !reponse.code || reponse.valeur === null)
    return { etat: "inconnu" };
  return {
    etat: "ok",
    code: {
      code: reponse.code,
      type: reponse.type === "pourcent" ? "pourcent" : "euros",
      valeur: reponse.valeur,
      cumulPack: reponse.cumul_pack === true,
    },
  };
}
