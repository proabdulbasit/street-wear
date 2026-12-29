import {nomProduit} from "./nom-produit";
import {texteTraduit} from "./traductions";
import {textesDeSecours} from "./textes-secours";
// Lectures du catalogue public, côté serveur seulement. Le navigateur ne reçoit que ce que
// ces fonctions renvoient : jamais de quantité, de produit caché ou épuisé, ni de réglage privé.
import { CHEMIN_PHOTO_VALIDE } from "@/lib/photos";
import { clientServeur } from "@/lib/backend.server";
import {
  LANGUE_DEPART,
  langueDuCookie,
  langueValide,
  type CategoriePublique,
  type Langue,
  type LigneCatalogue,
} from "@/lib/catalogue";
import { LOGO_SITE, NOM_SITE } from "@/lib/marque";

export type Site = {
  nom: string;
  description: string;
  logo: string | null;
  banderole?: {texte:string;fond:string;couleur:string;duree:number};
  icone?:string|null;
  couleurs: { noir: string; fond: string; accent: string };
  boutonLangue: boolean;
  langue: Langue;
  ouverte: boolean;
  fermeture: { texte: string; photo: string | null; mobile?:string|null;pc?:string|null };
  categories: CategoriePublique[];
  textes: Record<Langue, Record<string, string>>;
};

const COULEUR = /^#[0-9a-fA-F]{6}$/;
const PAGES_TEXTES = ["general", "catalogue", "fiche", "panier", "accueil"];
const PAR_LECTURE = 1000;

function photoOuRien(chemin: string | null | undefined): string | null {
  return chemin && CHEMIN_PHOTO_VALIDE.test(chemin) ? chemin : null;
}

function typeTaille(valeur: string): CategoriePublique["typeTaille"] {
  return valeur === "pointures" || valeur === "tailles" ? valeur : "unique";
}

/** Catégories actives, dans l'ordre choisi dans le panel. */
export async function lireCategories(): Promise<CategoriePublique[]> {
  const { data, error } = await clientServeur()
    .from("categories")
    .select(
      "id, nom_fr, nom_nl, nom_en, mot_fr, mot_nl, mot_en, pluriel_fr, pluriel_nl, pluriel_en, prefixe, type_taille, tailles, filtre_modele",
    )
    .eq("actif", true)
    .order("ordre")
    .order("nom_fr");
  if (error) throw new Error("Lecture des catégories impossible");
  return (data ?? []).map((c) => ({
    id: c.id,
    code: c.prefixe.toLowerCase(),
    nomFr: c.nom_fr,
    nomNl: c.nom_nl,
    nomEn: c.nom_en,
    motFr: c.mot_fr,
    motNl: c.mot_nl,
    motEn: c.mot_en,
    plurielFr: c.pluriel_fr,
    plurielNl: c.pluriel_nl,
    plurielEn: c.pluriel_en,
    typeTaille: typeTaille(c.type_taille),
    tailles: c.tailles,
    filtreModele: c.filtre_modele,
  }));
}

/** Tous les produits visibles et en stock, dans l'ordre du catalogue. Vide si la boutique est fermée. */
export async function lireCatalogue(filtres?: {categorieId?: string; marques: string[]; tailles: string[]}): Promise<LigneCatalogue[]> {
  const client = clientServeur();
  const lignes: LigneCatalogue[] = [];
  for (let debut = 0; ; debut += PAR_LECTURE) {
    const { data, error } = await client
      .rpc("catalogue_marques", { ...(filtres?.categorieId ? {p_categorie:filtres.categorieId}:{}), p_marques:filtres?.marques??[],p_tailles:filtres?.tailles??[] })
      .order("rang")
      .range(debut, debut + PAR_LECTURE - 1);
    if (error) throw new Error("Lecture du catalogue impossible");
    for (const p of data ?? []) {
      lignes.push({
        id: p.id,
        reference: p.reference,
        nom: nomProduit({nom:p.nom,modele:p.modele,marque:p.marque_nom?{nom:p.marque_nom}:null,chaussure:p.chaussure}),
        marqueId:p.marque_id, marqueNom:p.marque_nom,
        categorieId: p.categorie_id,
        modele: p.modele || null,
        prixCentimes: p.prix_centimes,
        photo: photoOuRien(p.photo),
        photoEntiere: p.photo_entiere === true,
        tailles: p.tailles ?? [],
        toutesTailles: p.toutes_tailles ?? [],
        derniere: p.derniere === true,
      });
    }
    if ((data ?? []).length < PAR_LECTURE) return lignes;
  }
}

/** Ce que toutes les pages client ont besoin de savoir : nom, couleurs, langue, catégories, textes. */
export async function lireSite(cookies: string, choisie?:Langue): Promise<Site> {
  const client = clientServeur();
  const [apparence, fermeture, textes, categories, banderole] = await Promise.all([
    client
      .from("apparence")
      .select(
        "nom_site, description, description_nl, description_en, logo, icone, couleur_accent, couleur_noir, couleur_fond, langue_depart, bouton_langue",
      )
      .maybeSingle(),
    client.from("reglages").select("boutique_ouverte,photo_fermeture,photo_fermeture_mobile,photo_fermeture_pc,texte_fermeture,texte_fermeture_nl,texte_fermeture_en").maybeSingle(),
    client.from("textes").select("cle, fr, nl, en").in("page", PAGES_TEXTES),
    lireCategories(),
    client.from("banderole").select("texte_fr,texte_nl,texte_en,fond,couleur,duree").eq("id",true).single(),
  ]);
  if (apparence.error || fermeture.error || textes.error || banderole.error) {
    throw new Error("Lecture du site impossible");
  }
  const a = apparence.data;
  const f = fermeture.data;
  const ouverte = f?.boutique_ouverte ?? true;
  // Sans choix du visiteur : la langue de départ réglée dans la base, puis le secours du code.
  const langue = choisie ?? langueDuCookie(cookies) ?? langueValide(a?.langue_depart) ?? LANGUE_DEPART;
  const actif=textesDeSecours(langue);
  for(const ligne of textes.data??[]){const valeur=langue==='nl'?ligne.nl:langue==='en'?ligne.en:ligne.fr;actif[ligne.cle]=valeur?.trim()||ligne.fr?.trim()||actif[ligne.cle]||'';}
  const couleur = (valeur: string | undefined, secours: string) =>
    valeur && COULEUR.test(valeur) ? valeur : secours;
  const boutonLangue = a?.bouton_langue ?? true;
  return {
    ...(banderole.data?{banderole:{texte:texteTraduit(banderole.data.texte_fr,banderole.data.texte_nl,banderole.data.texte_en,langue),fond:banderole.data.fond,couleur:banderole.data.couleur,duree:banderole.data.duree}}:{}),
    nom: a?.nom_site?.trim() || NOM_SITE,
    description: texteTraduit(a?.description,a?.description_nl,a?.description_en,langue),
    logo: a?.logo === LOGO_SITE.src ? LOGO_SITE.src : photoOuRien(a?.logo),
    icone:photoOuRien(a?.icone),
    couleurs: {
      noir: couleur(a?.couleur_noir, "#0c0c0d"),
      fond: couleur(a?.couleur_fond, "#f3f3ed"),
      accent: couleur(a?.couleur_accent, "#07a9d7"),
    },
    boutonLangue,
    langue,
    ouverte,
    fermeture: {
      texte: ouverte ? "" : ((langue==="nl"?f?.texte_fermeture_nl:langue==="en"?f?.texte_fermeture_en:f?.texte_fermeture)||f?.texte_fermeture||""),
      mobile:ouverte?null:photoOuRien(f?.photo_fermeture_mobile),
      pc:ouverte?null:photoOuRien(f?.photo_fermeture_pc),
      photo: ouverte ? null : photoOuRien(f?.photo_fermeture),
    },
    categories: ouverte ? categories.map(c=>({...c,nomFr:langue==="fr"?c.nomFr:"",nomNl:langue==="nl"?c.nomNl||c.nomFr:"",nomEn:langue==="en"?c.nomEn||c.nomFr:"",motFr:langue==="fr"?c.motFr:"",motNl:langue==="nl"?c.motNl||c.motFr:"",motEn:langue==="en"?c.motEn||c.motFr:"",plurielFr:langue==="fr"?c.plurielFr:"",plurielNl:langue==="nl"?c.plurielNl||c.plurielFr:"",plurielEn:langue==="en"?c.plurielEn||c.plurielFr:""})) : [],
    textes: { fr:langue==="fr"?actif:{},nl:langue==="nl"?actif:{},en:langue==="en"?actif:{} },
  };
}
