import {nomCategorie} from "./langue-panel";
import {NOM_PRODUIT_MAX} from "@/lib/nom-produit";
import {ChoixMarque} from "./ChoixMarque";
import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, useBlocker } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Camera, Copy, Images, Trash2, X } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { toast } from "sonner";

import {
  changerVisible,
  chargerCategories,
  chargerCompteurs,
  chargerProduit,
  dupliquerProduit,
  retirerFichiers,
  sans,
  type Categorie,
  type FicheProduitDonnees,
} from "@/components/admin/donnees";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ConflitDeStock } from "@/components/admin/Stock";
import { TaillesProduit } from "@/components/admin/TaillesProduit";
import { ordonnerTailles } from "@/lib/tailles";
import { PhotoProduit } from "@/components/PhotoProduit";
import { LARGEUR_MIN_NETTE, risqueFloue } from "@/lib/photos";
import { envoyerPhotoProduit, estTransparente } from "@/lib/photos-envoi";
import { enregistrerLaFiche, supprimerLeProduit } from "@/lib/produits-admin.functions";
import {
  centimesVersTexte,
  changementsStock,
  eurosVersCentimes,
  manquePublication,
  phraseManque,
  resoudreConflits,
  stockPerdu,
  type ConflitStock,
} from "@/lib/produits";

const PHOTOS_MAX = 12;

const REFUS: Record<string, string> = {
  absent: "Ce produit n'existe plus.",
  invalide: "Ce produit n'a pas pu être enregistré. Vérifie les champs, puis réessaie.",
  interdit: "Ta connexion n'est plus valable. Reconnecte-toi.",
};

const route = getRouteApi("/admin");

function message(erreur: unknown): string {
  return traduirePanel(erreur instanceof Error ? erreur.message : "Une erreur est survenue.");
}

export function FicheProduit({ identifiant }: { identifiant: string }) {
useLanguePanel();

  const nouveau = identifiant === "nouveau";
  const recherche = route.useSearch();
  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: chargerCategories });
  const produit = useQuery({
    queryKey: ["admin", "produit", identifiant],
    queryFn: () => chargerProduit(identifiant),
    enabled: !nouveau,
    // La fiche garde le stock lu à l'ouverture : le serveur le compare au moment d'enregistrer.
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  if (categories.isPending || (!nouveau && produit.isPending)) {
    return (
      <p className="text-muted-foreground" role="status">
        
        {traduirePanel("Chargement…")}
      </p>
    );
  }
  if (categories.isError || produit.isError || !categories.data?.length) {
    return (
      <p className="text-destructive" role="alert">
        {message(
          categories.error ?? produit.error ?? new Error(traduirePanel("Aucune catégorie n'existe encore.")),
        )}
      </p>
    );
  }
  const premiere = categories.data.find((c) => c.id === recherche.cat) ?? categories.data[0];
  const depart: FicheProduitDonnees = produit.data ?? {
    id: "",
    reference: "",
    nom: "",
    categorie_id: premiere?.id ?? "",
    modele: "",
    marque_id:null,
    prix_centimes: 0,
    conseil_pointure: "",
    visible: false,
    photos: [],
    entieres: [],
    stocks: {},
    tailles: null,
  };
  return (
    <Formulaire
      key={depart.id || "nouveau"}
      depart={depart}
      categories={categories.data}
      nouveau={nouveau}
    />
  );
}

type Champs = {
  nom: string;
  marqueId:string|null;
  categorieId: string;
  prix: string;
  modele: string;
  conseil: string;
  conseilNl: string;
  conseilEn: string;
  visible: boolean;
  photos: string[];
  entieres: string[];
  stocks: Record<string, number>;
};

function Formulaire({
  depart,
  categories,
  nouveau,
}: {
  depart: FicheProduitDonnees;
  categories: Categorie[];
  nouveau: boolean;
}) {
useLanguePanel();

  const navigate = route.useNavigate();
  const queryClient = useQueryClient();
  const champFichier = useRef<HTMLInputElement>(null);
  const quitterSansDemander = useRef(false);

  const [initial, setInitial] = useState<Champs>(() => ({
    nom: depart.nom,
    marqueId:depart.marque_id,
    categorieId: depart.categorie_id,
    prix: depart.prix_centimes > 0 ? centimesVersTexte(depart.prix_centimes) : "",
    modele: depart.modele,
    conseil: depart.conseil_pointure,
    conseilNl: depart.conseil_pointure_nl??"",
    conseilEn: depart.conseil_pointure_en??"",
    visible: depart.visible,
    photos: depart.photos,
    entieres: depart.entieres,
    stocks: depart.stocks,
  }));
  const [champs, setChamps] = useState<Champs>(initial);
  const [envoiPhotos, setEnvoiPhotos] = useState(0);
  const [progressionPhoto, setProgressionPhoto] = useState(0);
  const [photosEnEchec, setPhotosEnEchec] = useState<File[]>([]);
  const [erreur, setErreur] = useState("");
  const [suppressionOuverte, setSuppressionOuverte] = useState(false);
  // Stock lu dans la base : seules les tailles que je change partent au serveur, avec cette valeur.
  const [stocksLus, setStocksLus] = useState<Record<string, number>>(depart.stocks);
  const [taillesPropres, setTaillesPropres] = useState({ categorie: depart.categorie_id, tailles: depart.tailles });
  const [visibleEnBase, setVisibleEnBase] = useState(depart.visible);
  const [conflits, setConflits] = useState<ConflitStock[] | null>(null);
  const [taillesPerdues, setTaillesPerdues] = useState<
    { taille: string; quantite: number }[] | null
  >(null);
  // Largeur d'origine des photos ajoutées trop petites pour rester nettes.
  const [petites, setPetites] = useState<Record<string, number>>({});
  const champAppareil = useRef<HTMLInputElement>(null);
  const envoyerFiche = useServerFn(enregistrerLaFiche);
  const envoyerSuppression = useServerFn(supprimerLeProduit);
  const compteurs = useQuery({
    queryKey: ["admin", "produits", "compteurs"],
    queryFn: chargerCompteurs,
  });
  const seuil = compteurs.data?.seuil ?? 1;

  const categorie = categories.find((c) => c.id === champs.categorieId) ?? categories[0];
  const tailles = ordonnerTailles((taillesPropres.categorie === champs.categorieId ? taillesPropres.tailles : null) ?? categorie?.tailles ?? []);
  const modifie = JSON.stringify(champs) !== JSON.stringify(initial);
  const prixSaisi = champs.prix.trim() === "" ? 0 : eurosVersCentimes(champs.prix);
  const manque = manquePublication({
    nom: champs.nom||champs.modele,
    prixCentimes: prixSaisi,
    nombrePhotos: champs.photos.length,
  });
  // Tailles avec du stock que la catégorie choisie ne propose pas.
  const perdues = champs.categorieId === depart.categorie_id ? [] : stockPerdu(stocksLus, tailles);

  const blocage = useBlocker({
    shouldBlockFn: () => modifie && !quitterSansDemander.current,
    enableBeforeUnload: () => modifie && !quitterSansDemander.current,
    withResolver: true,
  });

  function changer<C extends keyof Champs>(cle: C, valeur: Champs[C]) {
    setChamps((avant) => ({ ...avant, [cle]: valeur }));
    setErreur("");
  }

  function retour() {
    void navigate({ to: ".", search: (prev) => sans(prev, "produit") });
  }

  function retourSansDemander() {
    quitterSansDemander.current = true;
    retour();
  }

  const rafraichir = async () => {
    await queryClient.invalidateQueries({ queryKey: ["admin", "produits"] });
    await queryClient.invalidateQueries({ queryKey: ["admin", "produit"] });
    await queryClient.invalidateQueries({ queryKey: ["admin", "modeles"] });
  };

  async function ajouterPhotos(evenement: ChangeEvent<HTMLInputElement>) {
    const place = PHOTOS_MAX - champs.photos.length;
    const tous = Array.from(evenement.target.files ?? []);
    const fichiers = tous.slice(0, Math.max(0, place));
    evenement.target.value = "";
    if (tous.length > fichiers.length) toast.error(traduirePanel(`${PHOTOS_MAX} photos au maximum par produit.`));
    await envoyerFichiers(fichiers);
  }

  async function envoyerFichiers(fichiers: File[]) {
    if (fichiers.length === 0) return;
    setEnvoiPhotos(fichiers.length);
    setPhotosEnEchec([]);
    for (const fichier of fichiers) {
      setProgressionPhoto(0);
      try {
        // L'original part dans l'espace réservé, les copies nettes sont créées dans le navigateur
        // puis envoyées directement dans le stockage.
        // Une photo sans fond s'affiche en entier sur la fiche ; les autres remplissent la zone.
        const sansFond = await estTransparente(fichier);
        const { chemin, largeur } = await envoyerPhotoProduit(fichier, { progression: setProgressionPhoto });
        if (risqueFloue(largeur)) setPetites((avant) => ({ ...avant, [chemin]: largeur }));
        setChamps((avant) => ({
          ...avant,
          photos: [...avant.photos, chemin],
          entieres: sansFond ? [...avant.entieres, chemin] : avant.entieres,
        }));
      } catch (e) {
        setPhotosEnEchec((avant) => [...avant, fichier]);
        toast.error(message(e));
      }
      setEnvoiPhotos((reste) => reste - 1);
    }
    setEnvoiPhotos(0);
  }

  function deplacerPhoto(index: number, sens: -1 | 1) {
    const cible = index + sens;
    if (cible < 0 || cible >= champs.photos.length) return;
    const photos = [...champs.photos];
    const [photo] = photos.splice(index, 1);
    if (!photo) return;
    photos.splice(cible, 0, photo);
    changer("photos", photos);
  }

  type Envoi = {
    lus: Record<string, number>;
    stocks: Record<string, number>;
    retirerTailles: boolean;
  };

  const enregistrement = useMutation({
    mutationFn: async (envoi: Envoi) => {
      if(champs.nom.length>NOM_PRODUIT_MAX)throw new Error(traduirePanel("Le nom complet ne peut pas dépasser 160 caractères."));
      if(!champs.modele.trim())throw new Error(traduirePanel("Ajoute un modèle."));
      if(!champs.marqueId)throw new Error(traduirePanel("Choisis une marque."));
      if (prixSaisi === null) throw new Error(traduirePanel("Écris le prix en euros, par exemple 59,90."));
      return envoyerFiche({
        data: {
          id: depart.id || null,
          nom: champs.nom,
          marqueId:champs.marqueId,
          categorieId: champs.categorieId,
          modele: champs.modele,
          prixCentimes: prixSaisi,
          conseil: categorie?.conseil_taille ? champs.conseil : "",
          conseilNl: categorie?.conseil_taille ? champs.conseilNl : "",
          conseilEn: categorie?.conseil_taille ? champs.conseilEn : "",
          visible: champs.visible,
          photos: champs.photos.map((chemin) => ({
            chemin,
            affichage: champs.entieres.includes(chemin)
              ? ("entiere" as const)
              : ("remplir" as const),
          })),
          // Seules les tailles que j'ai changées : un titre ou un prix ne réécrit jamais le stock.
          stocks: changementsStock(tailles, envoi.lus, envoi.stocks),
          retirerTailles: envoi.retirerTailles,
          tailles,
        },
      });
    },
    onSuccess: async (reponse) => {
      if (reponse.etat === "conflit") {
        setConflits(reponse.conflits);
        return;
      }
      setConflits(null);
      if (reponse.etat === "categorie") {
        setTaillesPerdues(reponse.tailles);
        return;
      }
      setTaillesPerdues(null);
      if (reponse.etat !== "ok") {
        setErreur(reponse.etat === "commande" ? traduirePanel("Une taille à retirer est dans une commande à valider. Modifie ou refuse cette commande avant de changer de catégorie.") : REFUS[reponse.etat] ?? "Ce produit n'a pas pu être enregistré.");
        return;
      }
      // Les fichiers des photos retirées partent ensuite ; la base garde ceux qu'une commande utilise.
      void retirerFichiers(reponse.retirees);
      await rafraichir();
      if (champs.visible && !reponse.visible) {
        toast.warning(traduirePanel(`Enregistré, mais caché : il manque ${traduirePanel(phraseManque(reponse.manque))}.`), {
          duration: 8000,
        });
      } else {
        toast.success(traduirePanel("Produit enregistré."));
      }
      retourSansDemander();
    },
    onError: (e) => setErreur(message(e)),
  });

  function soumettre() {
    if (occupe) return;
    if (!nouveau && !modifie) {
      toast(traduirePanel("Aucun changement à enregistrer."));
      return;
    }
    // Changer de catégorie ne retire jamais du stock sans le montrer d'abord.
    if (perdues.length > 0) {
      setTaillesPerdues(perdues);
      return;
    }
    enregistrement.mutate({ lus: stocksLus, stocks: champs.stocks, retirerTailles: false });
  }

  function resoudre(choix: "garder" | "mettre") {
    if (!conflits) return;
    const suite = resoudreConflits(stocksLus, champs.stocks, conflits, choix);
    setStocksLus(suite.lus);
    setChamps((avant) => ({ ...avant, stocks: suite.saisis }));
    enregistrement.mutate({
      lus: suite.lus,
      stocks: suite.saisis,
      retirerTailles: taillesPerdues !== null,
    });
  }

  const duplication = useMutation({
    mutationFn: () => dupliquerProduit(depart.id),
    onSuccess: async (id) => {
      await rafraichir();
      toast.success(traduirePanel("Copie créée. Elle reste cachée : ajoute ses photos et son stock."));
      quitterSansDemander.current = true;
      void navigate({ to: ".", search: (prev) => ({ ...prev, produit: id }) });
    },
    onError: (e) => toast.error(message(e)),
  });

  const masquage = useMutation({
    mutationFn: () => changerVisible(depart.id, false),
    onSuccess: async () => {
      await rafraichir();
      toast.success(traduirePanel("Produit caché."));
      retourSansDemander();
    },
    onError: (e) => toast.error(message(e)),
  });

  const suppression = useMutation({
    mutationFn: () => envoyerSuppression({ data: { id: depart.id } }),
    onSuccess: async (reponse) => {
      if (reponse.etat === "ok") {
        // Une photo encore utilisée par une commande reste dans le stockage : la base refuse de la retirer.
        void retirerFichiers(reponse.chemins);
        toast.success(traduirePanel("Produit supprimé."));
      } else {
        toast.error(traduirePanel(REFUS[reponse.etat] ?? "Ce produit n'a pas pu être supprimé."));
      }
      await rafraichir();
      retourSansDemander();
    },
    onError: () => toast.error(traduirePanel("Ce produit n'a pas pu être supprimé. Réessaie.")),
  });

  const champ = "h-12 rounded-xl bg-card text-base md:text-base";
  const occupe = enregistrement.isPending || envoiPhotos > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        soumettre();
      }}
      noValidate
      aria-labelledby="titre-fiche"
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={retour}
          aria-label={traduirePanel("Retour à la liste")}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 id="titre-fiche" className="truncate font-display text-2xl">
            {nouveau ? traduirePanel("Nouveau produit") : traduirePanel("Fiche produit")}
          </h1>
          {!nouveau && <p className="text-sm text-muted-foreground">{depart.reference}</p>}
        </div>
      </div>

      <section className="mt-4 rounded-3xl bg-card p-4" aria-labelledby="titre-photos">
        <h2 id="titre-photos" className="font-semibold">
          
          {traduirePanel("Photos")}
        </h2>
        <p className="text-sm text-muted-foreground">{traduirePanel("La première est la photo principale.")}</p>
        {champs.photos.length > 0 && (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2" aria-label={traduirePanel("Photos du produit")}>
            {champs.photos.map((chemin, index) => (
              <li
                key={chemin}
                className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-3 rounded-2xl border border-border p-2"
              >
                <div className="relative self-start">
                  <PhotoProduit photo={chemin} sizes="80px" alt={traduirePanel(`Photo ${index + 1}`)}
                    className="aspect-square w-full rounded-xl bg-muted" />
                  {index === 0 && (
                    <span className="absolute inset-x-0 bottom-0 rounded-b-xl bg-accent py-0.5 text-center text-[11px] font-bold text-accent-foreground">
                      
                      {traduirePanel("Principale")}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <div
                    className="grid grid-cols-2 gap-1"
                    role="group"
                    aria-label={traduirePanel(`Affichage de la photo ${index + 1} sur la fiche`)}
                  >
                    {(["remplir", "entiere"] as const).map((mode) => {
                      const actif = champs.entieres.includes(chemin) === (mode === "entiere");
                      return (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={actif}
                          onClick={() =>
                            changer(
                              "entieres",
                              mode === "entiere"
                                ? [...champs.entieres.filter((p) => p !== chemin), chemin]
                                : champs.entieres.filter((p) => p !== chemin),
                            )
                          }
                          className={`inline-flex min-h-11 items-center justify-center rounded-full border px-1 text-xs font-semibold leading-tight ${actif ? "border-foreground bg-primary text-primary-foreground" : "border-border"}`}
                        >
                          {mode === "remplir" ? traduirePanel("Remplir") : traduirePanel("Photo entière")}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-1 grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => deplacerPhoto(index, -1)}
                      aria-label={traduirePanel(`Avancer la photo ${index + 1}`)}
                      className="inline-flex h-11 items-center justify-center rounded-full border border-border disabled:opacity-40"
                    >
                      <ArrowLeft className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={index === champs.photos.length - 1}
                      onClick={() => deplacerPhoto(index, 1)}
                      aria-label={traduirePanel(`Reculer la photo ${index + 1}`)}
                      className="inline-flex h-11 items-center justify-center rounded-full border border-border disabled:opacity-40"
                    >
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        changer(
                          "photos",
                          champs.photos.filter((p) => p !== chemin),
                        )
                      }
                      aria-label={traduirePanel(`Retirer la photo ${index + 1}`)}
                      className="inline-flex h-11 items-center justify-center rounded-full border border-border text-destructive"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                {petites[chemin] !== undefined && (
                  <p role="status" className="col-span-2 mt-2 text-xs font-semibold leading-tight">
                    
                    {traduirePanel("Photo de")} {petites[chemin]}  {traduirePanel("px de large : elle risque d'être floue. Mieux vaut")}{" "}
                    {LARGEUR_MIN_NETTE}  {traduirePanel("px ou plus.")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        <input
          ref={champFichier}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
          multiple
          onChange={ajouterPhotos}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
        />
        <input
          ref={champAppareil}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={ajouterPhotos}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
        />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => champFichier.current?.click()}
            disabled={envoiPhotos > 0 || champs.photos.length >= PHOTOS_MAX}
            className="inline-flex min-h-12 h-auto items-center justify-center gap-2 rounded-full border border-dashed border-foreground text-base font-medium disabled:opacity-40 whitespace-normal break-words"
          >
            <Images className="size-5" aria-hidden="true" />
            
            {traduirePanel("Galerie")}
          </button>
          <button
            type="button"
            onClick={() => champAppareil.current?.click()}
            disabled={envoiPhotos > 0 || champs.photos.length >= PHOTOS_MAX}
            className="inline-flex min-h-12 h-auto items-center justify-center gap-2 rounded-full border border-dashed border-foreground text-base font-medium disabled:opacity-40 whitespace-normal break-words"
          >
            <Camera className="size-5" aria-hidden="true" />
            
            {traduirePanel("Appareil")}
          </button>
        </div>
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          {envoiPhotos > 0
            ? traduirePanel(`Envoi en cours… ${progressionPhoto} % (${envoiPhotos})`)
            : traduirePanel("JPG, PNG, WebP, HEIC ou HEIF. L'original est gardé à part, pour toi seulement.")}
        </p>
        {photosEnEchec.length > 0 && (
          <button type="button" disabled={envoiPhotos > 0} onClick={() => void envoyerFichiers(photosEnEchec.slice(0, PHOTOS_MAX - champs.photos.length))} className="mt-2 inline-flex min-h-11 h-auto items-center rounded-full border border-foreground px-4 disabled:opacity-40 whitespace-normal break-words">
            
            {traduirePanel("Réessayer")}
          </button>
        )}
      </section>

      <section className="mt-3 space-y-4 rounded-3xl bg-card p-4">
        <div className="space-y-2"><Label className="text-base">{traduirePanel("Marque")}</Label><ChoixMarque valeur={champs.marqueId} onChange={v=>changer("marqueId",v)}/></div>
        <div className="space-y-2"><Label htmlFor="modele" className="text-base">{traduirePanel("Modèle")}</Label><Input id="modele" required maxLength={40} value={champs.modele} onChange={e=>changer("modele",e.target.value)} className={champ}/></div>
        <div className="space-y-2">
          <Label htmlFor="categorie" className="text-base">
            
            {traduirePanel("Catégorie")}
          </Label>
          <Select
            value={champs.categorieId}
            onValueChange={(valeur) => changer("categorieId", valeur)}
          >
            <SelectTrigger id="categorie" className={champ}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id} className="min-h-11 text-base">
                  {nomCategorie(c)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {perdues.length > 0 && (
            <p role="status" className="text-sm font-semibold">
              « {nomCategorie(categorie)}  {traduirePanel("» ne propose pas ces tailles, qui ont du stock :")}{" "}
              {perdues.map((t) => `${t.taille} (${t.quantite})`).join(", ")}{traduirePanel(". Je te demanderai de confirmer avant de retirer ce stock.")}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="prix" className="text-base">
            
            {traduirePanel("Prix en euros")}
          </Label>
          <Input
            id="prix"
            inputMode="decimal"
            placeholder="59,90"
            maxLength={9}
            value={champs.prix}
            onChange={(e) => changer("prix", e.target.value)}
            className={champ}
          />
        </div>
        {categorie?.conseil_taille && (
          <div className="space-y-2">
            <Label htmlFor="conseil" className="text-base">
              
              {traduirePanel("Conseil de pointure")}
            </Label>
            <Input
              id="conseil"
              maxLength={120}
              placeholder={traduirePanel("Prends une pointure au-dessus.")}
              value={champs.conseil}
              onChange={(e) => changer("conseil", e.target.value)}
              className={champ}
            />
            {([['conseilNl',traduirePanel('Conseil NL')],['conseilEn',traduirePanel('Conseil EN')]] as const).map(([k,label])=><label key={k} className="block space-y-2"><span>{label}{champs.conseil&&!champs[k].trim()?traduirePanel(` — ${k==='conseilNl'?'NL':'EN'} manquant`):''}</span><Input maxLength={120} value={champs[k]} onChange={e=>changer(k,e.target.value)} className={champ}/></label>)}
          </div>
        )}
      </section>

      <section className="mt-3 rounded-3xl bg-card p-4" aria-labelledby="titre-stock">
        <h2 id="titre-stock" className="font-semibold">
          
          {traduirePanel("Stock")}
        </h2>
        <div className="mt-2">
          <TaillesProduit
            id={depart.id || null}
            tailles={tailles}
            stocksLus={stocksLus}
            valeurs={{ ...stocksLus, ...champs.stocks }}
            seuil={seuil}
            unique={categorie?.type_taille === "unique"}
            visible={visibleEnBase}
            indisponible={enregistrement.isPending || envoiPhotos > 0 || (!nouveau && champs.categorieId !== depart.categorie_id)}
            onChange={(taille, quantite) =>
              changer("stocks", { ...champs.stocks, [taille]: quantite })
            }
            onTailles={(suite, stocks) => {
              setTaillesPropres({ categorie: champs.categorieId, tailles: suite });
              const valeurs: Record<string, number> = {};
              for (const taille of suite) {
                const saisie = champs.stocks[taille];
                valeurs[taille] = saisie !== undefined && saisie !== (stocksLus[taille] ?? 0) ? saisie : stocks[taille] ?? 0;
              }
              setStocksLus(stocks);
              if (!nouveau) setInitial((avant) => ({ ...avant, stocks }));
              setChamps((avant) => ({ ...avant, stocks: valeurs }));
            }}
            onCacher={() => {
              setVisibleEnBase(false);
              setInitial((avant) => ({ ...avant, visible: false }));
              setChamps((avant) => ({ ...avant, visible: false }));
            }}
          />
        </div>
      </section>

      <section className="mt-3 rounded-3xl bg-card p-4">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <Label htmlFor="visible" className="text-base font-semibold">
            
            {traduirePanel("Visible sur le site")}
          </Label>
          <Switch
            id="visible"
            checked={champs.visible && manque.length === 0}
            disabled={manque.length > 0}
            onCheckedChange={(etat) => changer("visible", etat)}
          />
        </div>
        {manque.length > 0 && (
          <p role="status" className="mt-1 text-sm font-semibold">
            
            {traduirePanel("Ce produit reste caché : il manque")} {traduirePanel((phraseManque(manque))??"")}.
          </p>
        )}
      </section>

      {!nouveau && (
        <section className="mt-3 grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={duplication.isPending}
            onClick={() =>
              modifie ? toast.error(traduirePanel("Enregistre d'abord tes changements.")) : duplication.mutate()
            }
            className="min-h-12 h-auto rounded-full bg-card text-base whitespace-normal break-words"
          >
            <Copy className="size-4" aria-hidden="true" />
            
            {traduirePanel("Dupliquer")}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setSuppressionOuverte(true)}
            className="min-h-12 h-auto rounded-full bg-card text-base text-destructive whitespace-normal break-words"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            
            {traduirePanel("Supprimer")}
          </Button>
        </section>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-3xl px-4 py-3">
          <p role="alert" className={`text-sm text-destructive ${erreur ? "mb-2" : "sr-only"}`}>
            {traduirePanel((erreur)??"")}
          </p>
          <Button type="submit" disabled={occupe} className="min-h-12 h-auto w-full rounded-full text-base whitespace-normal break-words">
            {enregistrement.isPending ? traduirePanel("Enregistrement…") : traduirePanel("Enregistrer")}
          </Button>
        </div>
      </div>

      <AlertDialog open={blocage.status === "blocked"}>
        <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-md rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{traduirePanel("Quitter sans enregistrer ?")}</AlertDialogTitle>
            <AlertDialogDescription className="text-base">
              
              {traduirePanel("Tes changements sur ce produit seront perdus.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <Button
              type="button"
              onClick={() => blocage.reset?.()}
              className="min-h-12 h-auto rounded-full text-base whitespace-normal break-words"
            >
              
              {traduirePanel("Rester")}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                // Les photos envoyées mais jamais enregistrées sont retirées du stockage.
                void retirerFichiers(champs.photos.filter((p) => !initial.photos.includes(p)));
                blocage.proceed?.();
              }}
              className="min-h-12 h-auto rounded-full bg-card text-base whitespace-normal break-words"
            >
              
              {traduirePanel("Quitter sans enregistrer")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ConflitDeStock
        conflits={conflits}
        tailles={tailles}
        enCours={enregistrement.isPending}
        onGarder={() => resoudre("garder")}
        onMettre={() => resoudre("mettre")}
      />

      <AlertDialog open={taillesPerdues !== null && conflits === null}>
        <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-md rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{traduirePanel("Changer de catégorie ?")}</AlertDialogTitle>
            <AlertDialogDescription className="text-base text-foreground">
              « {nomCategorie(categorie)}  {traduirePanel("» ne propose pas ces tailles. Leur stock sera retiré :")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="space-y-1" aria-label={traduirePanel("Stock qui sera retiré")}>
            {(taillesPerdues ?? []).map((t) => (
              <li
                key={t.taille}
                className="flex justify-between rounded-xl border border-border px-3 py-2"
              >
                <span className="font-semibold">{t.taille}</span>
                <span>
                  {t.quantite} {traduirePanel(t.quantite > 1 ? "pièces" : "pièce")}
                </span>
              </li>
            ))}
          </ul>
          <AlertDialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={enregistrement.isPending}
              onClick={() => {
                setTaillesPerdues(null);
                changer("categorieId", depart.categorie_id);
              }}
              className="min-h-12 h-auto rounded-full bg-card text-base whitespace-normal break-words"
            >
              
              {traduirePanel("Garder l'ancienne catégorie")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={enregistrement.isPending}
              onClick={() =>
                enregistrement.mutate({
                  lus: stocksLus,
                  stocks: champs.stocks,
                  retirerTailles: true,
                })
              }
              className="min-h-12 h-auto rounded-full text-base whitespace-normal break-words"
            >
              {enregistrement.isPending ? traduirePanel("En cours…") : traduirePanel("Changer et retirer ce stock")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={suppressionOuverte} onOpenChange={setSuppressionOuverte}>
        <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-md rounded-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{traduirePanel("Supprimer ce produit ?")}</AlertDialogTitle>
            <AlertDialogDescription className="text-base">
              « {depart.nom}  {traduirePanel("» disparaît du site et du panel, avec ses photos et son stock. C'est définitif, impossible de le récupérer. Les commandes déjà passées gardent son nom, son prix et sa photo. Tu peux aussi seulement le cacher.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="min-h-12 h-auto rounded-full bg-card text-base whitespace-normal break-words">
              
              {traduirePanel("Annuler")}
            </AlertDialogCancel>
            <Button
              type="button"
              variant="outline"
              disabled={masquage.isPending || suppression.isPending}
              onClick={() => masquage.mutate()}
              className="min-h-12 h-auto rounded-full bg-card text-base whitespace-normal break-words"
            >
              
              {traduirePanel("Cacher sans supprimer")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={masquage.isPending || suppression.isPending}
              onClick={() => suppression.mutate()}
              className="min-h-12 h-auto rounded-full text-base whitespace-normal break-words"
            >
              
              {traduirePanel("Supprimer définitivement")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
