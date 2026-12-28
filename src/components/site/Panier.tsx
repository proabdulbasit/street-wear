import {SelecteurLangue} from "./SelecteurLangue";
import { useEcranFixe } from "./useEcranFixe";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useHydrated } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

import { motDe, plurielDe, selonLangue, type CategoriePublique, type FichePublique } from "@/lib/catalogue";
import { requeteEtatPanier } from "@/lib/catalogue-requetes";
import {
  ajouterAuPanier,
  calculerPanier,
  etapeCommande,
  piecesDuPanier,
  quantiteDansPanier,
  resteAAjouter,
  type ArticlePublic,
  type BarrePack,
  type LignePanier,
} from "@/lib/panier";
import { codePostalBelge, prixDuMessage } from "@/lib/commande";
import { envoyerCommande } from "@/lib/commande.functions";
import { couperBulle, etatBulle, piecesManquantes } from "@/lib/panier-affichage";
import { rappelPack } from "@/lib/panier-rappel";
import { nomBulle } from "@/lib/barres-panier";
import { useClavier } from "@/hooks/use-clavier";
import { verifierCode } from "@/lib/panier.functions";
import { calculePromos } from "@/lib/promos";
import { largeursPhoto, nomFichier } from "@/lib/photos";
import { BarresPromo, type Mots } from "./BarresPromo";

import { ChoixArticle, type Choix } from "./ChoixArticle";
import {
  brouillonActuel,
  cleDeCommande,
  enregistrerPanier,
  garderBrouillon,
  garderConfirmation,
  oublierBrouillon,
  panierActuel,
  usePanier,
  type Brouillon,
} from "./panier-appareil";
import { CodePromo, LigneArticle, Recuperation, ZoneBas, type LigneVue } from "./PanierVues";
import { useSite } from "./Site";
import { notifAjout } from "./BulleAjout";

const RELECTURE = 20_000;
const DUREE_ANNULER = 5000;
const DUREE_MESSAGE = 2200;
const DUREE_ALERTE = 6000;

type Message = { texte: string; annuler?: () => void; confirmer?: () => void; cle: number; duree: number };

/** Mesure seulement la barre, sans redimensionner le panneau avec le clavier. */
function usePlaceBas(
  racine: RefObject<HTMLDivElement | null>,
  bas: RefObject<HTMLDivElement | null>,
  affichee: boolean,
) {
  const [place, setPlace] = useState(110);
  useEffect(() => {
    const mesurer = () => setPlace(bas.current?.offsetHeight ?? 0);
    mesurer();
    const observateur = new ResizeObserver(mesurer);
    if (bas.current) observateur.observe(bas.current);
    return () => observateur.disconnect();
  }, [racine, bas, affichee]);
  return place;
}

function montreChamp(champ: HTMLElement, zone: HTMLElement, bas: HTMLElement, demande: RefObject<number>) {
  const moi = ++demande.current;
  const c = champ.getBoundingClientRect();
  const haut = zone.getBoundingClientRect().top + 16;
  const fin = bas.getBoundingClientRect().top - 16;
  const secoue = () => {
    if (moi !== demande.current || !champ.isConnected) return;
    champ.classList.remove("pn-secoue");
    void champ.offsetWidth;
    champ.classList.add("pn-secoue");
    champ.addEventListener("animationend", () => {
      if (moi === demande.current) champ.classList.remove("pn-secoue");
    }, { once: true });
  };
  if (c.top >= haut && c.bottom <= fin) return secoue();
  const calme = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  zone.scrollBy({ top: (c.top + c.bottom) / 2 - (haut + fin) / 2, behavior: calme ? "auto" : "smooth" });
  const debut = performance.now();
  let avant = zone.scrollTop;
  let stable = debut;
  const regarde = (temps: number) => {
    if (moi !== demande.current || !champ.isConnected) return;
    if (zone.scrollTop !== avant) { avant = zone.scrollTop; stable = temps; }
    if (temps - stable > 120 || temps - debut > 1200) secoue();
    else window.requestAnimationFrame(regarde);
  };
  window.requestAnimationFrame(regarde);
}

/** Page du panier : une seule page, tout défile sauf l'en-tête et la zone du bas. */
export function Panier({ surFermer }: { surFermer: () => void }) {
  const { site, t, langue } = useSite();
  const navigate = useNavigate();
  const panier = usePanier();
  // Le panier se lit sur l'appareil : avant cette lecture, on n'affiche ni liste ni « panier vide ».
  const [pret, setPret] = useState(false);
  useEffect(() => setPret(true), []);

  const [brouillon, setBrouillon] = useState<Brouillon>(brouillonActuel);
  const changer = useCallback((morceau: Partial<Brouillon>) => {
    setBrouillon((avant) => {
      const nouveau = { ...avant, ...morceau };
      garderBrouillon(nouveau);
      return nouveau;
    });
  }, []);

  const [message, setMessage] = useState<Message | null>(null);
  const dire = useCallback((texte: string, annuler?: () => void, duree?: number) => {
    setMessage({
      texte,
      cle: Date.now(),
      duree: duree ?? (annuler ? DUREE_ANNULER : DUREE_MESSAGE),
      ...(annuler ? { annuler } : {}),
    });
  }, []);
  useEffect(() => {
    if (!message) return;
    const attente = window.setTimeout(() => setMessage(null), message.duree);
    return () => window.clearTimeout(attente);
  }, [message]);

  const [choix, setChoix] = useState<(Choix & { remplace?: LignePanier }) | null>(null);
  const [occupe, setOccupe] = useState(false);
  // Vrai dès le premier toucher, sans attendre l'affichage : deux touchers ne font qu'un envoi.
  const envoiEnCours = useRef(false);
  const [messageCode, setMessageCode] = useState("");

  const racine = useRef<HTMLDivElement>(null);
  const defile = useRef<HTMLDivElement>(null);
  const zoneBas = useRef<HTMLDivElement>(null);
  const demandeChamp = useRef(0);
  const annonceAttente = useRef(0);
  const [annonceChamp, setAnnonceChamp] = useState("");
  useEffect(() => () => {
    demandeChamp.current++;
    window.clearTimeout(annonceAttente.current);
  }, []);
  const signalerChamp = (element: HTMLElement | null, texte: string) => {
    window.clearTimeout(annonceAttente.current);
    setAnnonceChamp("");
    annonceAttente.current = window.setTimeout(() => setAnnonceChamp(texte), 50);
    const zone = defile.current;
    const bas = zoneBas.current;
    const champ = element?.closest<HTMLElement>(".pn-champ") ?? element;
    if (champ && zone && bas) montreChamp(champ, zone, bas, demandeChamp);
  };
  const hydrate=useHydrated();
  useEcranFixe(hydrate, defile);
  const zoneVilles = useRef<HTMLDivElement>(null);
  const champPrenom = useRef<HTMLInputElement>(null);
  const champPostal=useRef<HTMLInputElement>(null);
  const [postalVerifie,setPostalVerifie]=useState(false);
  const piege = useRef<HTMLInputElement>(null);
  const placeBas = usePlaceBas(racine, zoneBas, pret && panier.length > 0);
  const avecArticles = pret && panier.length > 0;
  useClavier(hydrate && avecArticles, defile, zoneBas);

  const demandes = useMemo(
    () => panier.map(({ id, taille, quantite }) => ({ id, taille, quantite })),
    [panier],
  );
  const lecture = useQuery({
    ...requeteEtatPanier(demandes),
    enabled: demandes.length > 0,
    placeholderData: keepPreviousData,
    refetchInterval: RELECTURE,
    refetchOnWindowFocus: true,
    // Les prix sont relus à chaque ouverture du panier et à chaque retour sur la page.
    refetchOnMount: "always",
  });
  const etat = lecture.data;

  // Ce qu'on sait de chaque produit : la réponse du serveur, sinon la fiche lue au moment de l'ajout.
  // `null` : le serveur ne le connaît plus (retiré ou boutique fermée).
  const ajoutes = useRef(new Map<string, ArticlePublic>());
  const connus = useMemo(() => {
    const carte = new Map<string, ArticlePublic | null>(ajoutes.current);
    if (etat) {
      for (const id of etat.ids) carte.set(id, etat.articles.find((a) => a.id === id) ?? null);
    }
    return carte;
    // `panier` : un article ajouté depuis la fenêtre de choix arrive avec sa fiche.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etat, panier]);

  const categorieDe = useCallback(
    (ligne: LignePanier): CategoriePublique | undefined => {
      const article = connus.get(ligne.id);
      const code = ligne.reference.split("-")[0]?.toLowerCase() ?? "";
      return (
        (article ? site.categories.find((c) => c.id === article.categorieId) : undefined) ??
        site.categories.find((c) => c.code === code)
      );
    },
    [connus, site.categories],
  );

  const vues: LigneVue[] = panier.map((ligne) => {
    const article = connus.get(ligne.id);
    const vendu =
      article === null || (article !== undefined && (article.stocks[ligne.taille] ?? 0) < 1);
    // Le prix affiché est toujours celui du serveur ; celui gardé sur l'appareil ne sert qu'en attendant.
    return {
      ligne,
      categorie: categorieDe(ligne),
      vendu,
      prixCentimes: article?.prixCentimes ?? ligne.prixCentimes,
    };
  });

  // Estimation affichée tout de suite, avec la même règle que le serveur. Un article que le serveur
  // n'a pas encore confirmé compte au prix gardé sur l'appareil.
  const articles = useMemo(() => {
    const liste: ArticlePublic[] = [];
    for (const ligne of panier) {
      const article = connus.get(ligne.id);
      if (article === null || liste.some((a) => a.id === ligne.id)) continue;
      if (article) liste.push(article);
      else {
        const stocks: Record<string, number> = {};
        for (const autre of panier)
          if (autre.id === ligne.id) stocks[autre.taille] = autre.quantite;
        liste.push({ id: ligne.id, categorieId: "", prixCentimes: ligne.prixCentimes, stocks });
      }
    }
    return liste;
  }, [panier, connus]);
  const packs = useMemo(() => (etat?.packs ?? []).map(p=>({...p,nom:nomBulle(p.reglagesBarre,langue,p.nom)})), [etat,langue]);
  const calcul = useMemo(
    () => calculerPanier(demandes, articles, packs, brouillon.code),
    [demandes, articles, packs, brouillon.code],
  );
  const barres=useMemo(()=>calculePromos(piecesDuPanier(demandes,articles).map(p=>({...p,prix:p.prixCentimes,photo:etat?.stock.find(s=>s.id===p.id)?.photo??(panier.find(l=>l.id===p.id)?.photo?`/images/p/${nomFichier(panier.find(l=>l.id===p.id)!.photo!,largeursPhoto(panier.find(l=>l.id===p.id)!.photo!)[0]??600)}`:"")})),packs.map(p=>({id:p.id,nom:p.nom,prix:p.prixCentimes,lignes:p.lignes})),etat?.stock??[]).promos.map(p=>({...p,fois:p.remise>0?p.fois:0,visible:p.visible&&(packs.find(x=>x.id===p.pack.id)?.afficher??false)})),[demandes,articles,packs,etat,panier]);
  const mots:Mots=Object.fromEntries(site.categories.map(c=>[c.id,{un:motDe(c,langue),plusieurs:plurielDe(c,langue)}]));


  // Retrait et livraison : un choix coupé dans le panel disparaît.
  const villes = useMemo(
    () =>
      (etat?.villes ?? []).map((v) => ({
        id: v.id,
        nom: selonLangue(langue, v.nom, v.nomNl, v.nomEn),
      })),
    [etat, langue],
  );
  const modes: ("retrait" | "livraison")[] = etat
    ? [
        ...(villes.length > 0 ? (["retrait"] as const) : []),
        ...(etat.livraison.active ? (["livraison"] as const) : []),
      ]
    : [];
  const mode =
    brouillon.mode && modes.includes(brouillon.mode) ? brouillon.mode : (modes[0] ?? null);
  const ville = villes.some((v) => v.id === brouillon.ville) ? brouillon.ville : null;
  const minimum = etat?.livraison.minimum ?? 1;

  // Une quantité plus grande que le stock est ramenée au stock, et le client est prévenu.
  // Un prix changé dans le panel remplace sans rien dire celui gardé sur l'appareil.
  useEffect(() => {
    if (!etat || lecture.isPlaceholderData) return;
    const courant = panierActuel();
    let stockChange = false;
    let prixChange = false;
    const corrige = courant.map((ligne) => {
      const article = etat.articles.find((a) => a.id === ligne.id);
      if (!article) return ligne;
      const stock = article.stocks[ligne.taille] ?? 0;
      const quantite = stock >= 1 && stock < ligne.quantite ? stock : ligne.quantite;
      if (quantite !== ligne.quantite) stockChange = true;
      if (article.prixCentimes !== ligne.prixCentimes) prixChange = true;
      return quantite === ligne.quantite && article.prixCentimes === ligne.prixCentimes
        ? ligne
        : { ...ligne, quantite, prixCentimes: article.prixCentimes };
    });
    if (!stockChange && !prixChange) return;
    enregistrerPanier(corrige);
    if (stockChange) dire(t("panier.stock_change"));
  }, [etat, lecture.isPlaceholderData, dire, t]);

  const envoyer = useServerFn(envoyerCommande);
  const verifier = useServerFn(verifierCode);
  const essaiCode = useMutation({
    mutationFn: (code: string) => verifier({ data: { code } }),
    onSuccess: (reponse) => {
      if (reponse.etat === "ok") {
        setMessageCode("");
        changer({ code: reponse.code });
      } else
        setMessageCode(t(reponse.etat === "trop" ? "panier.code_trop" : "panier.code_inconnu"));
    },
    onError: () => setMessageCode(t("panier.code_erreur")),
  });

  const retirer = (ligne: LignePanier) => {
    const avant = panierActuel();
    enregistrerPanier(avant.filter((l) => !(l.id === ligne.id && l.taille === ligne.taille)));
    dire(t("panier.retire", { nom: ligne.nom }), () => enregistrerPanier(avant));
  };

  const ouvrirChoix = (
    categorie: CategoriePublique | undefined,
    options: { rond?: BarrePack["ronds"][number]; remplace?: LignePanier },
  ) => {
    if (!categorie) {
      void navigate({ to: "/catalogue" });
      return;
    }
    const { rond, remplace } = options;
    const barre = rond?packs.map(pack=>({pack})).find(p=>p.pack.lignes[rond.ligne]?.categorieId===rond.categorieId):undefined;
    const dejaChoisie =
      panier.find((l) => categorieDe(l)?.id === categorie.id && l !== remplace)?.taille ?? "";
    const taille =
      categorie.typeTaille === "unique"
        ? ""
        : remplace
          ? remplace.taille
          : categorie.typeTaille === "pointures"
            ? dejaChoisie
            : "";
    const rappel=remplace?t("choix.remplacer"):"";
    setChoix({
      categorie,
      taille,
      rappel,
      ...(barre && rond ? { pack: { id: barre.pack.id, ligne: rond.ligne } } : {}),
      ...(remplace ? { remplace } : {}),
    });
  };

  /** Livraison sous le minimum : toutes les catégories, seulement les produits en stock. */
  const ouvrirAjout = (rappel: string) => {
    const premiere = site.categories[0];
    if (!premiere) {
      void navigate({ to: "/catalogue" });
      return;
    }
    setChoix({ categorie: premiere, categories: site.categories, taille: "", rappel });
  };

  const sansRemplace = (lignes: readonly LignePanier[]) => {
    const r = choix?.remplace;
    return r ? lignes.filter((l) => !(l.id === r.id && l.taille === r.taille)) : [...lignes];
  };

  const ajouter = (fiche: FichePublique, taille: string): boolean => {
    const base = sansRemplace(panierActuel());
    const disponible = fiche.tailles.find((x) => x.taille === taille)?.disponible ?? 0;
    if (resteAAjouter(disponible, quantiteDansPanier(base, fiche.id, taille)) < 1) {
      dire(t("panier.derniere_piece"));
      return false;
    }
    const stocks: Record<string, number> = {};
    for (const x of fiche.tailles) stocks[x.taille] = x.disponible;
    ajoutes.current.set(fiche.id, {
      id: fiche.id,
      categorieId: fiche.categorieId,
      prixCentimes: fiche.prixCentimes,
      stocks,
    });
    const courant = panierActuel();
    const remplace = choix?.remplace;
    const place = remplace
      ? courant.findIndex((l) => l.id === remplace.id && l.taille === remplace.taille)
      : -1;
    const nouveau = ajouterAuPanier(
      base,
      {
        id: fiche.id,
        reference: fiche.reference,
        taille,
        nom: fiche.nom,
        prixCentimes: fiche.prixCentimes,
        photo: fiche.photos[0] ?? null,
      },
      1,
      disponible,
    );
    if (quantiteDansPanier(nouveau, fiche.id, taille) <= quantiteDansPanier(base, fiche.id, taille)) return false;
    // Un article de remplacement prend la place de l'article épuisé dans la liste.
    if (place >= 0 && nouveau.length > base.length) {
      const [ajoute] = nouveau.splice(nouveau.length - 1, 1);
      if (ajoute) nouveau.splice(place, 0, ajoute);
    }
    enregistrerPanier(nouveau);
    if(choix?.continuer){
      const infos=[...articles.filter(a=>a.id!==fiche.id),ajoutes.current.get(fiche.id)!];
      const actuel=calculePromos(piecesDuPanier(nouveau.map(({id,taille,quantite})=>({id,taille,quantite})),infos).map(p=>({id:p.id,categorieId:p.categorieId,prix:p.prixCentimes,photo:""})),packs.map(p=>({id:p.id,nom:p.nom,prix:p.prixCentimes,lignes:p.lignes})),[]).promos.find(p=>p.pack.id===choix.continuer?.id);
      const manque=choix.continuer.objectif-(actuel?.cases.filter(c=>c.unite).length??0);
      if(actuel?.fois||manque===0)setChoix(null);else setChoix({...choix,rappel:rappelPack({langue,categorie:choix.categorie,manque,objectif:choix.continuer.objectif,prixCentimes:actuel?.pack.prix??0})});
    }else setChoix(null);
    notifAjout();
    return true;
  };

  const pieces = calcul.pieces;
  const premiereVendue = vues.find((vue) => vue.vendu);
  const etape = etapeCommande({
    vendu: premiereVendue !== undefined,
    mode,
    ville: ville !== null,
    pieces,
    minimumLivraison: minimum,
    prenom: brouillon.prenom,
  });
  const manque = mode === "livraison" ? piecesManquantes(pieces, minimum) : 0;
  const texteManque = t(manque === 1 ? "panier.manque_un" : "panier.manque_plusieurs", {
    n: manque,
  });
  const textePieces = `${pieces} ${t(pieces === 1 ? "panier.piece" : "panier.pieces")}`;
  const etatDeLaBulle = etatBulle({ etape, occupe, guide: brouillon.guide });
  const bulle = {
    ...couperBulle(
      t(etatDeLaBulle.cle, {
        pieces: textePieces,
        n: manque,
        mot: t(manque === 1 ? "catalogue.article" : "catalogue.articles"),
      }),
    ),
    logo: etatDeLaBulle.logo,
  };

  const commander: (totalConfirme?: number) => Promise<void> = async (totalConfirme) => {
    if (occupe || envoiEnCours.current) return;
    if (etape === "remplacer" && premiereVendue) {
      ouvrirChoix(premiereVendue.categorie, { remplace: premiereVendue.ligne });
      return;
    }
    if (etape && !brouillon.guide) changer({ guide: true });
    if (etape === "article") {
      ouvrirAjout(texteManque);
      return;
    }
    if (etape === "ville") {
      signalerChamp(zoneVilles.current, t("panier.choisis_ville"));
      return;
    }
    if (etape === "prenom") {
      signalerChamp(champPrenom.current, t("panier.ecris_prenom"));
      return;
    }
    if (!mode) return;
    if(mode==="livraison"&&!codePostalBelge.safeParse(brouillon.codePostal).success){setPostalVerifie(true);signalerChamp(champPostal.current,t("panier.code_postal_erreur"));return;}
    // Tout est prêt : le serveur revérifie tout, enregistre la commande, puis WhatsApp s'ouvre.
    envoiEnCours.current = true;
    setOccupe(true);
    try {
      // Dernière lecture avant l'envoi : un article devenu indisponible n'est jamais transmis.
      const frais = await lecture.refetch();
      if (frais.error) throw frais.error;
      const courant = panierActuel();
      const articlesFrais = frais.data?.articles ?? [];
      const lignes = courant.flatMap(({ id, taille, quantite }) => {
        const article = articlesFrais.find((a) => a.id === id);
        return article && (article.stocks[taille] ?? 0) > 0 ? [{ id, taille, quantite }] : [];
      });
      if (lignes.length !== courant.length) {
        dire(t("panier.stock_change"), undefined, DUREE_ALERTE);
        return;
      }
      const demande = {
        lignes,
        prenom: brouillon.prenom.trim(),
        mode,
        ville: mode === "retrait" ? ville : null,
        codePostal:mode==="livraison"?brouillon.codePostal:"",
        precision: brouillon.precisionOuverte ? brouillon.precision.trim() : "",
        code: brouillon.code?.code ?? null,
        langue,
      };
      // La clé ne change pas tant que la commande reste la même : pas de doublon.
      const cle = cleDeCommande(JSON.stringify(demande));
      const reponse = await envoyer({
        data: {
          ...demande,
          cle,
          totalCentimes: totalConfirme ?? calcul.totalCentimes,
          piege: piege.current?.value ?? "",
        },
      });
      if (reponse.etat === "ok") {
        // La commande est enregistrée : le récapitulatif reste le temps de la visite, le panier est vidé.
        garderConfirmation({ cle, recap: reponse.recap });
        await navigate({ to: "/confirmation", replace: true });
        enregistrerPanier([]);
        oublierBrouillon();
        // Dans la même page : une nouvelle fenêtre est souvent bloquée sur téléphone.
        if (reponse.lien) window.location.assign(reponse.lien);
        return;
      }
      if (reponse.etat === "ferme") dire(t("panier.bientot"), undefined, DUREE_ALERTE);
      else if (reponse.etat === "trop") dire(t("panier.trop_commandes"), undefined, DUREE_ALERTE);
      else if (reponse.etat === "code") {
        changer({ code: null });
        dire(t("panier.code_perime"), undefined, DUREE_ALERTE);
      } else if (reponse.etat === "total") {
        // Le client garde son panier et choisit explicitement le nouveau total.
        changer({ code: reponse.code });
        await lecture.refetch();
        setMessage({
          texte: t("panier.nouveau_total", { prix: prixDuMessage(reponse.totalCentimes, langue) }),
          cle: Date.now(),
          duree: DUREE_ALERTE,
          confirmer: () => { setMessage(null); void commander(reponse.totalCentimes); },
          annuler: () => {},
        });
      } else {
        // Stock ou réglage changé : rien n'est créé, le panier se remet à jour.
        await lecture.refetch();
        dire(
          t(reponse.etat === "epuise" ? "panier.stock_change" : "panier.a_verifier"),
          undefined,
          DUREE_ALERTE,
        );
        if (reponse.etat === "epuise") defile.current?.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch {
      // Connexion coupée : le panier et les champs restent remplis, on peut réessayer sans doublon.
      dire(t("panier.envoi_erreur"), undefined, DUREE_ALERTE);
    } finally {
      envoiEnCours.current = false;
      setOccupe(false);
    }
  };

  const vide = pret && panier.length === 0;

  return hydrate ? createPortal(
    <><div className="pn-voile" aria-hidden />
    <div ref={racine} className="pn pn-ouvre" data-testid="page-panier">
      <p className="sr-only" aria-live="polite">{annonceChamp}</p>
      <header className="pn-entete">
        <h1>
          {t("panier.titre")} {pret && pieces > 0 ? <span>· {pieces}</span> : null}
        </h1>
        <button
          type="button"
          className="pn-rond"
          aria-label={t("panier.fermer")}
          onClick={surFermer}
        >
          <X aria-hidden />
        </button>
      </header>
      <div className="flex justify-end px-4"><SelecteurLangue/></div>

      {vide ? (
        <div className="pn-centre" data-testid="panier-vide">
          <h2>{t("panier.vide.titre")}</h2>
          <p>{t("panier.vide.texte")}</p>
          <Link to="/catalogue" className="pn-cta simple">
            {t("panier.vide.bouton")}
          </Link>
        </div>
      ) : pret ? (
        <>
          <div
            ref={defile}
            className="pn-defile"

          >
            <div className="pn-contenu">
            {/* Champ piège : invisible et hors du clavier, un vrai client le laisse vide. */}
            <input
              ref={piege}
              className="pn-piege"
              type="text"
              name="site_web"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
            />
            <BarresPromo langue={langue} reglages={Object.fromEntries(packs.map(p=>[p.id,p.reglagesBarre??{}]))} t={t} promos={barres} mots={mots} prixMeilleur={t("panier.prix_deja_meilleur")} onChoisir={(categorieId,packId)=>{
              const categorie=site.categories.find(c=>c.id===categorieId),pack=packs.find(p=>p.id===packId),promo=barres.find(p=>p.pack.id===packId);
              if(!categorie||!pack||!promo)return;
              const ligne=pack.lignes.findIndex(l=>l.categorieId===categorieId);
              const objectif=pack.lignes.reduce((s,l)=>s+l.quantite,0);
              const unique=new Set(pack.lignes.map(l=>l.categorieId)).size===1;
              const manque=objectif-promo.cases.filter(c=>c.unite).length;
              setChoix({categorie,taille:categorie.typeTaille==="pointures"?panier.find(l=>categorieDe(l)?.id===categorieId)?.taille??"":"",pack:{id:packId,ligne},rappel:unique?rappelPack({langue,categorie,manque,objectif,prixCentimes:pack.prixCentimes}):"",...(unique?{continuer:{id:packId,objectif}}:{})});
            }}/>
            <ul className="ap-liste">
              {vues.map((vue) => (
                <LigneArticle
                  key={`${vue.ligne.id}-${vue.ligne.taille}`}
                  vue={vue}
                  surRetirer={() => retirer(vue.ligne)}
                  surRemplacer={() => ouvrirChoix(vue.categorie, { remplace: vue.ligne })}
                />
              ))}
            </ul>
            {etat ? (
              <Recuperation
                modes={modes}
                mode={mode}
                villes={villes}
                ville={ville}
                manque={manque}
                minimum={minimum}
                lignes={panier.map(l=>({...l,nom:etat?.noms?.[l.id]??l.nom}))}
                prenom={brouillon.prenom}
                precision={brouillon.precision}
                precisionOuverte={brouillon.precisionOuverte}
                zoneVilles={zoneVilles}
                champPrenom={champPrenom}
                champPostal={champPostal}
                codePostal={brouillon.codePostal}
                erreurPostal={postalVerifie&&!codePostalBelge.safeParse(brouillon.codePostal).success?t("panier.code_postal_erreur"):""}
                surPostal={(codePostal)=>changer({codePostal:codePostal.replace(/\D/g,"").slice(0,4)})}
                surVerifierPostal={()=>setPostalVerifie(true)}
                surMode={(nouveau) => {changer({ mode: nouveau, guide: true });if(nouveau==="livraison")window.requestAnimationFrame(()=>champPostal.current?.scrollIntoView({block:"center",behavior:"smooth"}));}}
                surVille={(id) => changer({ ville: id, guide: true })}
                surAjouter={() => ouvrirAjout(texteManque)}
                surPrenom={(prenom) => changer({ prenom })}
                surPrecision={(precision) => changer({ precision })}
                surOuvrirPrecision={() => changer({ precisionOuverte: true })}
              />
            ) : lecture.isError ? (
              <div className="flex flex-col items-start gap-2 pt-4">
                <p className="pn-note non">{t("panier.erreur")}</p>
                <button
                  type="button"
                  className="pn-remplace"
                  onClick={() => void lecture.refetch()}
                >
                  {t("catalogue.reessayer")}
                </button>
              </div>
            ) : null}
            <CodePromo
              calcul={calcul}
              nomDuPack={calcul.packs[0]?.nom ?? ""}
              message={messageCode}
              verification={essaiCode.isPending}
              surCode={(code) => essaiCode.mutate(code)}
              surRetirerCode={() => {
              setMessageCode("");
              changer({ code: null });
              }}
              surEffacerMessage={() => setMessageCode("")}
            />
            </div>
          </div>
          <ZoneBas
            zone={zoneBas}
            calcul={calcul}
            bulle={bulle}
            textePieces={textePieces}
            occupe={occupe}
            surBouton={() => void commander()}
          />
        </>
      ) : null}

      <ChoixArticle
        choix={choix}
        panier={sansRemplace(panier)}
        surFermer={() => setChoix(null)}
        surAjout={ajouter}
        surMessage={dire}
      />

      {message
        ? createPortal(
            <div
              key={message.cle}
              className="pn-toast"
              role="status"
              data-testid="message-panier"
              style={{ bottom: (vide ? 12 : placeBas) + 12 }}
            >
              <span>{message.texte}</span>
              {message.confirmer ? (
                <button type="button" onClick={() => message.confirmer?.()}>
                  {t("panier.confirmer_total")}
                </button>
              ) : null}
              {message.annuler ? (
                <button
                  type="button"
                  onClick={() => {
                    message.annuler?.();
                    setMessage(null);
                  }}
                >
                  {t("panier.annuler")}
                </button>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </div></>, document.body
  ) : null;
}
