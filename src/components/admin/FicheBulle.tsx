import {nomCategorie} from "./langue-panel";
import {prixPanel} from "./langue-panel";
import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { ArrowLeft, Camera, RotateCcw, Trash2, X } from "lucide-react";
import { useRef, useState, type ChangeEvent, type MouseEvent } from "react";
import { toast } from "sonner";

import { sans } from "@/components/admin/donnees";
import {
  enregistrerBulle,
  supprimerBulle,
  type AccueilAdmin,
  type PhotoBulleAdmin,
} from "@/components/admin/donnees-accueil";
import { Bulle } from "@/components/site/Bulle";
import { CarrouselPromos } from "@/components/site/CarrouselPromos";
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
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  COULEURS_BULLE,
  LARGEUR_PHOTO_CONSEILLEE,
  PLACES_PHOTO,
  couleurValide,
  type CouleurBulle,
  type PhotoBulle,
  type PlacePhoto,
  type TypePhoto,
} from "@/lib/accueil";
import { adressePhoto } from "@/lib/photos";
import { envoyerPhoto, mesurerPhoto } from "@/lib/photos-envoi";
import { centimesVersTexte, eurosVersCentimes, } from "@/lib/produits";

const route = getRouteApi("/admin");

const NOMS_COULEUR: Record<CouleurBulle, string> = {
  bleu: "Bleu",
  jaune_fluo: "Jaune fluo",
  bleu_nuit: "Bleu nuit",
  bordeaux: "Bordeaux",
  vert: "Vert",
  violet: "Violet",
  noir: "Noir",
  sable: "Sable",
};
const NOMS_PLACE: Record<PlacePhoto, string> = {
  gauche: "Gauche",
  droite: "Droite",
  devant: "Devant",
};
const AUCUN = "aucun";

function message(erreur: unknown): string {
  return traduirePanel(erreur instanceof Error ? erreur.message : "Une erreur est survenue.");
}

function versApercu(photo: PhotoBulleAdmin): PhotoBulle {
  return {
    chemin: photo.chemin,
    place: (PLACES_PHOTO as readonly string[]).includes(photo.place)
      ? (photo.place as PlacePhoto)
      : "devant",
    x: photo.centre_x / 100,
    y: photo.centre_y / 100,
    zoom: photo.zoom,
    ratio: photo.largeur && photo.hauteur ? photo.largeur / photo.hauteur : 433 / 548,
  };
}

export function FicheBulle({
  identifiant,
  categorieId,
  donnees,
}: {
  identifiant: string;
  /** Pour une nouvelle bulle de catégorie : la catégorie qu'elle ouvre. */
  categorieId?: string;
  donnees: AccueilAdmin;
}) {
useLanguePanel();

  const navigate = route.useNavigate();
  const queryClient = useQueryClient();
  const nouvelle = identifiant === "nouvelle";
  const depart = donnees.bulles.find((b) => b.id === identifiant);
  const type = depart?.type ?? (categorieId ? "categorie" : "promo");
  const categorie = donnees.categories.find((c) => c.id === (depart?.categorie_id ?? categorieId));
  const promo = type === "promo";

  const [titre, setTitre] = useState(depart?.titre ?? categorie?.nom_fr ?? "");
  const [titreNl, setTitreNl] = useState(depart?.titre_nl ?? categorie?.nom_nl ?? "");
  const [sousTitre, setSousTitre] = useState(depart?.sous_titre ?? "");
  const [sousTitreNl, setSousTitreNl] = useState(depart?.sous_titre_nl ?? "");
  const [titreEn, setTitreEn] = useState(depart?.titre_en ?? categorie?.nom_en ?? "");
  const [sousTitreEn, setSousTitreEn] = useState(depart?.sous_titre_en ?? "");
  const [prix, setPrix] = useState(
    depart?.prix_centimes !== null && depart?.prix_centimes !== undefined
      ? centimesVersTexte(depart.prix_centimes)
      : "",
  );
  const [couleur, setCouleur] = useState<CouleurBulle>(
    depart ? couleurValide(depart.couleur) : promo ? "violet" : "noir",
  );
  const [typePhoto, setTypePhoto] = useState<TypePhoto>(depart?.type_photo ?? "sans_fond");
  const [photos, setPhotos] = useState<PhotoBulleAdmin[]>(depart?.photos ?? []);
  const [packId, setPackId] = useState(depart?.pack_id ?? "");
  const [lien, setLien] = useState(depart?.lien ?? "");
  const [actif, setActif] = useState(depart?.actif ?? true);
  const [envoi, setEnvoi] = useState(0);
  const [progressionPhoto, setProgressionPhoto] = useState(0);
  const [photosEnEchec, setPhotosEnEchec] = useState<File[]>([]);
  const [erreur, setErreur] = useState("");
  const [rejouer, setRejouer] = useState(0);
  const [grande, setGrande] = useState(true);
  const [suppressionOuverte, setSuppressionOuverte] = useState(false);
  const champFichier = useRef<HTMLInputElement>(null);

  const retour = () => void navigate({ to: ".", search: (prev) => sans(prev, "bulle", "cat") });
  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["admin", "accueil"] });

  const maximum = typePhoto === "decor" ? 1 : 3;
  const visibles = photos.slice(0, maximum);
  const pack = donnees.packs.find((p) => p.id === packId);
  const prixCentimes = prix.trim() === "" ? null : eurosVersCentimes(prix);
  const prixAffiche = pack ? pack.prix_centimes : prixCentimes;
  const lienProduit = lien.startsWith("p:");
  const produitsVisibles = donnees.produits.filter((p) => p.visible);

  function changerPhoto(chemin: string, changement: Partial<PhotoBulleAdmin>) {
    setPhotos((avant) => avant.map((p) => (p.chemin === chemin ? { ...p, ...changement } : p)));
  }

  async function ajouterPhotos(evenement: ChangeEvent<HTMLInputElement>) {
    const fichiers = Array.from(evenement.target.files ?? []).slice(0, maximum - visibles.length);
    evenement.target.value = "";
    await envoyerFichiers(fichiers);
  }

  async function envoyerFichiers(fichiers: File[]) {
    if (fichiers.length === 0) return;
    setEnvoi(fichiers.length);
    setPhotosEnEchec([]);
    for (const fichier of fichiers) {
      setProgressionPhoto(0);
      try {
        const taille = await mesurerPhoto(fichier);
        // La photo est réduite dans le navigateur, puis envoyée directement dans le stockage.
        const chemin = await envoyerPhoto(fichier, { progression: setProgressionPhoto });
        setPhotos((avant) => {
          const libre =
            PLACES_PHOTO.find((place) => !avant.some((p) => p.place === place)) ?? "devant";
          // « Devant » d'abord : une seule photo se place au centre.
          const place = avant.some((p) => p.place === "devant") ? libre : "devant";
          return [...avant, { chemin, place, centre_x: 50, centre_y: 60, zoom: 1, ...taille }];
        });
      } catch (e) {
        setPhotosEnEchec((avant) => [...avant, fichier]);
        toast.error(message(e));
      }
      setEnvoi((reste) => reste - 1);
    }
    setEnvoi(0);
  }

  function toucher(evenement: MouseEvent<HTMLButtonElement>, chemin: string) {
    const cadre = evenement.currentTarget.getBoundingClientRect();
    changerPhoto(chemin, {
      centre_x: Math.round(
        Math.min(100, Math.max(0, ((evenement.clientX - cadre.left) / cadre.width) * 100)),
      ),
      centre_y: Math.round(
        Math.min(100, Math.max(0, ((evenement.clientY - cadre.top) / cadre.height) * 100)),
      ),
    });
  }

  const enregistrement = useMutation({
    mutationFn: async () => {
      if (titre.trim() === "") throw new Error(traduirePanel("Ajoute un titre."));
      if (promo && visibles.length === 0)
        throw new Error(traduirePanel("Ajoute une photo : elle est obligatoire pour une promo."));
      if (promo && !pack && prix.trim() !== "" && prixCentimes === null) {
        throw new Error(traduirePanel("Écris le prix en euros, par exemple 120, ou laisse le champ vide."));
      }
      if (
        typePhoto === "sans_fond" &&
        new Set(visibles.map((p) => p.place)).size !== visibles.length
      ) {
        throw new Error(
          traduirePanel("Deux photos ont la même place. Choisis Gauche, Droite ou Devant pour chacune."),
        );
      }
      const liste = promo ? donnees.bulles.filter((b) => b.type === "promo") : donnees.bulles;
      return enregistrerBulle(
        {
          ...(depart ? { id: depart.id } : {}),
          type,
          pack_id: packId || null,
          categorie_id: categorie?.id ?? null,
          titre,
          titre_nl: titreNl,
          titre_en: titreEn,
          sous_titre: sousTitre,
          sous_titre_nl: sousTitreNl,
          sous_titre_en: sousTitreEn,
          prix_centimes: prixCentimes,
          couleur,
          type_photo: typePhoto,
          lien,
          actif,
          photos: visibles,
        },
        Math.max(0, ...liste.map((b) => b.ordre)) + 1,
      );
    },
    onSuccess: async () => {
      await rafraichir();
      toast.success(traduirePanel("Bulle enregistrée."));
      retour();
    },
    onError: (e) => setErreur(message(e)),
  });

  const suppression = useMutation({
    mutationFn: () => supprimerBulle(identifiant),
    onSuccess: async () => {
      await rafraichir();
      toast.success(traduirePanel("Bulle supprimée."));
      retour();
    },
    onError: (e) => toast.error(message(e)),
  });

  if ((!nouvelle && !depart) || (type === "categorie" && !categorie)) {
    return (
      <p className="text-destructive" role="alert">
        
        {traduirePanel("Cette bulle n'existe plus.")}
      </p>
    );
  }

  const champ = "h-12 rounded-xl bg-background text-base md:text-base";
  const interrupteur = "flex min-h-12 items-center justify-between gap-3";
  const segment = (choisi: boolean) =>
    `inline-flex h-11 flex-1 items-center justify-center rounded-full text-sm font-semibold ${choisi ? "bg-primary text-primary-foreground" : "text-foreground"}`;
  const occupe = enregistrement.isPending || envoi > 0;
  const apercu = (
    <Bulle
      key={rejouer}
      promo={promo}
      titre={titre.trim() || traduirePanel("Titre")}
      {...(sousTitre.trim() ? { sousTitre: sousTitre.trim() } : {})}
      {...(promo && prixAffiche !== null ? { prix: prixPanel(prixAffiche) } : {})}
      couleur={couleur}
      typePhoto={typePhoto}
      photos={visibles.map(versApercu)}
    />
  );

  return (
    <form
      noValidate
      aria-labelledby="titre-bulle"
      onSubmit={(e) => {
        e.preventDefault();
        setErreur("");
        if (!occupe) enregistrement.mutate();
      }}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={retour}
          aria-label={traduirePanel("Retour à l'accueil du panel")}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 id="titre-bulle" className="truncate font-display text-2xl">
            {promo ? (nouvelle ? traduirePanel("Nouvelle promo") : traduirePanel("Bulle promo")) : traduirePanel("Bulle de catégorie")}
          </h1>
          {categorie && (
            <p className="text-sm text-muted-foreground">{traduirePanel("Ouvre le catalogue")} {nomCategorie(categorie)}</p>
          )}
        </div>
      </div>

      <section className="mt-4 rounded-3xl bg-card p-4" aria-labelledby="titre-apercu">
        <div className="flex items-center justify-between gap-2">
          <h2 id="titre-apercu" className="font-semibold">
            
            {traduirePanel("Aperçu sur mobile")}
          </h2>
          <button
            type="button"
            onClick={() => setRejouer((n) => n + 1)}
            className="inline-flex min-h-11 h-auto items-center gap-2 rounded-full border border-border px-4 text-sm font-medium whitespace-normal break-words"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            
            {traduirePanel("Rejouer")}
          </button>
        </div>
        <div className="mt-3 flex justify-center" data-testid="apercu-bulle">
          {promo ? (
            <div className="w-full max-w-[355px] [&_.bulle]:!aspect-[355/329]">
              <CarrouselPromos
                key={rejouer}
                nom={traduirePanel("Aperçu de la promo")}
                titres={[titre]}
                textes={{ precedente: "", suivante: "", numero: () => "" }}
              >
                {apercu}
              </CarrouselPromos>
            </div>
          ) : (
            <div
              className="cats !block"
              data-n="1"
              style={{ width: 172, height: grande ? 395 : 193 }}
            >
              {apercu}
            </div>
          )}
        </div>
        {!promo && (
          <div
            className="mt-3 flex gap-1 rounded-full bg-background p-1"
            role="group"
            aria-label={traduirePanel("Format de l'aperçu")}
          >
            <button
              type="button"
              aria-pressed={grande}
              onClick={() => setGrande(true)}
              className={segment(grande)}
            >
              
              {traduirePanel("Grande à gauche")}
            </button>
            <button
              type="button"
              aria-pressed={!grande}
              onClick={() => setGrande(false)}
              className={segment(!grande)}
            >
              
              {traduirePanel("Petite à droite")}
            </button>
          </div>
        )}
      </section>

      <section className="mt-3 rounded-3xl bg-card p-4" aria-labelledby="titre-photos-bulle">
        <h2 id="titre-photos-bulle" className="font-semibold">
          {promo ? traduirePanel("Photos (obligatoire)") : traduirePanel("Photos")}
        </h2>
        <div
          className="mt-3 flex gap-1 rounded-full bg-background p-1"
          role="group"
          aria-label={traduirePanel("Type de photo")}
        >
          <button
            type="button"
            aria-pressed={typePhoto === "sans_fond"}
            onClick={() => setTypePhoto("sans_fond")}
            className={segment(typePhoto === "sans_fond")}
          >
            
            {traduirePanel("Sans fond")}
          </button>
          <button
            type="button"
            aria-pressed={typePhoto === "decor"}
            onClick={() => setTypePhoto("decor")}
            className={segment(typePhoto === "decor")}
          >
            
            {traduirePanel("Avec décor")}
          </button>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {typePhoto === "sans_fond"
            ? traduirePanel("1 à 3 articles détourés, en PNG ou WebP transparent. Chacun flotte à sa place.")
            : traduirePanel("Une seule photo complète. Touche l'article sur la photo, puis règle le zoom.")}
        </p>

        <ul className="mt-3 space-y-3" aria-label={traduirePanel("Photos de la bulle")}>
          {visibles.map((photo, rang) => (
            <li key={photo.chemin} className="rounded-2xl border border-border p-3">
              <div className="flex items-start gap-3">
                {typePhoto === "decor" ? (
                  <button
                    type="button"
                    onClick={(e) => toucher(e, photo.chemin)}
                    aria-label={traduirePanel("Touche l'article sur la photo")}
                    data-testid="photo-a-toucher"
                    className="relative block w-full max-w-64 cursor-crosshair overflow-hidden rounded-xl bg-muted"
                  >
                    <img
                      src={adressePhoto(photo.chemin, 600)}
                      alt=""
                      className="block w-full"
                      draggable={false}
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground bg-accent/80"
                      style={{ left: `${photo.centre_x}%`, top: `${photo.centre_y}%` }}
                    />
                  </button>
                ) : (
                  <img
                    src={adressePhoto(photo.chemin, 600)}
                    alt={traduirePanel(`Photo ${rang + 1}`)}
                    className="size-24 shrink-0 rounded-xl bg-primary object-contain"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  {typePhoto === "sans_fond" && (
                    <Select
                      value={photo.place}
                      onValueChange={(place) => changerPhoto(photo.chemin, { place })}
                    >
                      <SelectTrigger aria-label={traduirePanel(`Place de la photo ${rang + 1}`)} className={champ}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PLACES_PHOTO.map((place) => (
                          <SelectItem key={place} value={place} className="min-h-11 h-auto text-base whitespace-normal break-words">
                            {traduirePanel(NOMS_PLACE[place])}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setPhotos((avant) => avant.filter((p) => p.chemin !== photo.chemin))
                    }
                    aria-label={traduirePanel(`Retirer la photo ${rang + 1}`)}
                    className="inline-flex min-h-11 h-auto items-center gap-2 rounded-full border border-border px-4 text-sm font-medium text-destructive whitespace-normal break-words"
                  >
                    <X className="size-4" aria-hidden="true" />
                    
                    {traduirePanel("Retirer")}
                  </button>
                </div>
              </div>
              {typePhoto === "decor" && (
                <div className="mt-3 space-y-2">
                  <Label className="text-sm font-medium">{traduirePanel("Zoom")}</Label>
                  <Slider
                    aria-label={traduirePanel("Zoom de la photo")}
                    min={0.6}
                    max={2.5}
                    step={0.05}
                    value={[photo.zoom]}
                    onValueChange={([zoom]) => changerPhoto(photo.chemin, { zoom: zoom ?? 1 })}
                    className="h-11 [&_[role=slider]]:size-7"
                  />
                </div>
              )}
              {photo.largeur !== null && photo.largeur < LARGEUR_PHOTO_CONSEILLEE && (
                <p className="mt-2 text-sm text-destructive" role="alert">
                  
                  {traduirePanel("Cette photo fait")} {photo.largeur}  {traduirePanel("px de large : elle risque d'être floue. Conseillé : au moins")} {LARGEUR_PHOTO_CONSEILLEE} px.
                </p>
              )}
            </li>
          ))}
        </ul>
        <input
          ref={champFichier}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
          multiple={maximum > 1}
          onChange={ajouterPhotos}
          className="sr-only"
          aria-hidden="true"
          tabIndex={-1}
        />
        {visibles.length < maximum && (
          <button
            type="button"
            onClick={() => champFichier.current?.click()}
            disabled={envoi > 0}
            className="mt-3 inline-flex min-h-12 h-auto w-full items-center justify-center gap-2 rounded-full border border-dashed border-foreground text-base font-medium whitespace-normal break-words"
          >
            <Camera className="size-5" aria-hidden="true" />
            {envoi > 0 ? traduirePanel(`Envoi en cours… ${progressionPhoto} % (${envoi})`) : traduirePanel("Ajouter une photo")}
          </button>
        )}
        {photosEnEchec.length > 0 && (
          <button type="button" disabled={envoi > 0} onClick={() => void envoyerFichiers(photosEnEchec.slice(0, maximum - visibles.length))} className="mt-2 inline-flex min-h-11 h-auto items-center rounded-full border border-foreground px-4 disabled:opacity-40 whitespace-normal break-words">
            
            {traduirePanel("Réessayer")}
          </button>
        )}
      </section>

      <section className="mt-3 space-y-4 rounded-3xl bg-card p-4">
        <div className="space-y-2">
          <Label htmlFor="bulle-titre" className="text-base">
            
            {traduirePanel("Titre")}
          </Label>
          <Input
            id="bulle-titre"
            value={titre}
            maxLength={30}
            onChange={(e) => setTitre(e.target.value)}
            className={champ}
          />
          <p className="text-sm text-muted-foreground">
            
            {traduirePanel("Titre affiché sur la bulle de l'accueil et du catalogue. Le panier utilise le nom du pack, réglé séparément. Les titres NL et EN remplacent le titre français dans leur langue ; vides, ils reprennent le français.")}
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="bulle-titre-nl" className="text-base">
            
            {traduirePanel("Titre en néerlandais (facultatif)")}
          </Label>
          <Input
            id="bulle-titre-nl"
            value={titreNl}
            maxLength={30}
            onChange={(e) => setTitreNl(e.target.value)}
            className={champ}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="bulle-titre-en" className="text-base">
            
            {traduirePanel("Titre en anglais (facultatif)")}
          </Label>
          <Input
            id="bulle-titre-en"
            value={titreEn}
            maxLength={30}
            onChange={(e) => setTitreEn(e.target.value)}
            className={champ}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="bulle-sous-titre" className="text-base">
            
            {traduirePanel("Sous-titre (facultatif)")}
          </Label>
          <Input
            id="bulle-sous-titre"
            value={sousTitre}
            maxLength={50}
            onChange={(e) => setSousTitre(e.target.value)}
            className={champ}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="bulle-sous-titre-nl" className="text-base">
            
            {traduirePanel("Sous-titre en néerlandais (facultatif)")}
          </Label>
          <Input
            id="bulle-sous-titre-nl"
            value={sousTitreNl}
            maxLength={50}
            onChange={(e) => setSousTitreNl(e.target.value)}
            className={champ}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="bulle-sous-titre-en" className="text-base">
            
            {traduirePanel("Sous-titre en anglais (facultatif)")}
          </Label>
          <Input
            id="bulle-sous-titre-en"
            value={sousTitreEn}
            maxLength={50}
            onChange={(e) => setSousTitreEn(e.target.value)}
            className={champ}
          />
        </div>
        <fieldset>
          <legend className="text-base font-medium">{traduirePanel("Couleur")}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {(Object.keys(COULEURS_BULLE) as CouleurBulle[]).map((nom) => {
              const [, fond, vive] = COULEURS_BULLE[nom];
              return (
                <button
                  key={nom}
                  type="button"
                  aria-pressed={couleur === nom}
                  aria-label={traduirePanel(NOMS_COULEUR[nom])}
                  title={traduirePanel(NOMS_COULEUR[nom])}
                  onClick={() => setCouleur(nom)}
                  className={`inline-flex size-12 items-center justify-center rounded-full border-2 ${couleur === nom ? "border-foreground" : "border-transparent"}`}
                >
                  <span
                    className="size-9 rounded-full border-4"
                    style={{ backgroundColor: vive, borderColor: fond }}
                  />
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{traduirePanel(NOMS_COULEUR[couleur])}</p>
        </fieldset>
      </section>

      {promo && (
        <section className="mt-3 space-y-4 rounded-3xl bg-card p-4">
          <div className="space-y-2">
            <Label htmlFor="bulle-pack" className="text-base">
              
              {traduirePanel("Pack lié")}
            </Label>
            <Select value={packId || AUCUN} onValueChange={(v) => setPackId(v === AUCUN ? "" : v)}>
              <SelectTrigger id="bulle-pack" className={champ}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={AUCUN} className="min-h-11 h-auto text-base whitespace-normal break-words">
                  
                  {traduirePanel("Aucun pack")}
                </SelectItem>
                {donnees.packs.map((p) => (
                  <SelectItem key={p.id} value={p.id} className="min-h-11 text-base">
                    {p.nom}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {pack ? (
            <p className="text-sm text-muted-foreground">
              
              {traduirePanel("La bulle affiche le prix du pack (")}{prixPanel(pack.prix_centimes)}{traduirePanel(") et ouvre le catalogue sur la première catégorie du pack. Couper le pack cache aussi cette bulle.")}
            </p>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="bulle-prix" className="text-base">
                  
                  {traduirePanel("Prix en euros (facultatif)")}
                </Label>
                <Input
                  id="bulle-prix"
                  inputMode="decimal"
                  maxLength={9}
                  value={prix}
                  onChange={(e) => setPrix(e.target.value)}
                  className={champ}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="bulle-lien" className="text-base">
                  
                  {traduirePanel("Au clic, ouvrir")}
                </Label>
                <Select
                  value={lienProduit ? "produit" : lien || AUCUN}
                  onValueChange={(v) =>
                    setLien(
                      v === AUCUN
                        ? ""
                        : v === "produit"
                          ? `p:${produitsVisibles[0]?.reference ?? ""}`
                          : v,
                    )
                  }
                >
                  <SelectTrigger id="bulle-lien" className={champ}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={AUCUN} className="min-h-11 h-auto text-base whitespace-normal break-words">
                      
                      {traduirePanel("Tout le catalogue")}
                    </SelectItem>
                    {donnees.categories
                      .filter((c) => c.actif)
                      .map((c) => (
                        <SelectItem
                          key={c.id}
                          value={`cat:${c.prefixe.toLowerCase()}`}
                          className="min-h-11 h-auto text-base whitespace-normal break-words"
                        >
                          
                          {traduirePanel("Catégorie")} {nomCategorie(c)}
                        </SelectItem>
                      ))}
                    {produitsVisibles.length > 0 && (
                      <SelectItem value="produit" className="min-h-11 h-auto text-base whitespace-normal break-words">
                        {traduirePanel("Un produit…")}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
              {lienProduit && (
                <div className="space-y-2">
                  <Label htmlFor="bulle-produit" className="text-base">
                    
                    {traduirePanel("Produit à ouvrir")}
                  </Label>
                  <Select value={lien} onValueChange={setLien}>
                    <SelectTrigger id="bulle-produit" className={champ}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {produitsVisibles.map((p) => (
                        <SelectItem
                          key={p.id}
                          value={`p:${p.reference}`}
                          className="min-h-11 text-base"
                        >
                          {p.nom} · {p.reference}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </>
          )}
        </section>
      )}

      <section className="mt-3 rounded-3xl bg-card p-4">
        <div className={interrupteur}>
          <Label htmlFor="bulle-active" className="text-base">
            
            {traduirePanel("Active")}
          </Label>
          <Switch id="bulle-active" checked={actif} onCheckedChange={setActif} />
        </div>
        <p className="text-sm text-muted-foreground">
          
          {traduirePanel("Coupée, la bulle disparaît de l'accueil au prochain chargement.")}
        </p>
      </section>

      {!nouvelle && (
        <button
          type="button"
          onClick={() => setSuppressionOuverte(true)}
          className="mt-3 inline-flex min-h-12 h-auto w-full items-center justify-center gap-2 rounded-full border border-border bg-card text-base font-medium text-destructive whitespace-normal break-words"
        >
          <Trash2 className="size-5" aria-hidden="true" />
          
          {traduirePanel("Supprimer cette bulle")}
        </button>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-3xl">
          {erreur && (
            <p className="mb-2 text-sm text-destructive" role="alert">
              {traduirePanel((erreur)??"")}
            </p>
          )}
          <Button
            type="submit"
            disabled={occupe}
            className="h-13 w-full rounded-full text-base font-bold whitespace-normal break-words"
          >
            {enregistrement.isPending ? traduirePanel("Enregistrement…") : traduirePanel("Enregistrer")}
          </Button>
        </div>
      </div>

      <AlertDialog open={suppressionOuverte} onOpenChange={setSuppressionOuverte}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{traduirePanel("Supprimer cette bulle ?")}</AlertDialogTitle>
            <AlertDialogDescription>{traduirePanel("Ses photos seront aussi supprimées.")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12 h-auto rounded-full whitespace-normal break-words">{traduirePanel("Annuler")}</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={suppression.isPending}
              onClick={() => suppression.mutate()}
              className="min-h-12 h-auto rounded-full whitespace-normal break-words"
            >
              
              {traduirePanel("Supprimer")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
