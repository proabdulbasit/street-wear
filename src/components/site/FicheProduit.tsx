import * as Dialogue from "@radix-ui/react-dialog";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ImageOff, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";

import type { FichePublique, LigneCatalogue } from "@/lib/catalogue";
import { requeteCatalogue, requeteFiche } from "@/lib/catalogue-requetes";
import { adressePhoto } from "@/lib/photos";
import { ajouterAuPanier, quantiteDansPanier, resteAAjouter } from "@/lib/panier";
import { PhotoProduit } from "@/components/PhotoProduit";
import { formaterPrix } from "@/lib/produits";
import { cn } from "@/lib/utils";

import { enregistrerPanier, panierActuel, usePanier } from "./panier-appareil";
import { TitreProduit } from "./TitreProduit";
import { useSite } from "./Site";
import { notifAjout } from "./BulleAjout";

const RELECTURE = 15_000;

/** Le produit déjà reçu avec le catalogue : la fiche s'ouvre avec, sans attendre le serveur. */
function carteEnMemoire(client: QueryClient, reference: string): LigneCatalogue | undefined {
  return client.getQueryData(requeteCatalogue.queryKey)?.find((p) => p.reference === reference);
}

/** La photo de la carte, déjà à l'écran : elle sert de fond pendant que la grande se charge. */
function photoDejaChargee(photo?: string): string {
  if (!photo || typeof document === "undefined") return "";
  const image = Array.from(document.querySelectorAll<HTMLImageElement>(".ct-photo img")).find(
    (i) => i.complete && i.getAttribute("src") === adressePhoto(photo, 600),
  );
  return image?.currentSrc ?? "";
}

/** Sur mobile, un glissement vers le bas (quand le contenu est tout en haut) ferme la feuille. */
function useGlisserPourFermer(
  feuille: RefObject<HTMLDivElement | null>,
  zone: RefObject<HTMLDivElement | null>,
  surFermer: () => void,
) {
  const fermer = useRef(surFermer);
  fermer.current = surFermer;

  useEffect(() => {
    const element = feuille.current;
    if (!element) return;
    let departX = 0;
    let departY = 0;
    let departTemps = 0;
    let ecart = 0;
    let etat: "indecis" | "glisse" | "non" = "non";

    const debut = (e: TouchEvent) => {
      const doigt = e.touches[0];
      if (!doigt || e.touches.length !== 1 || window.matchMedia("(min-width: 768px)").matches) {
        etat = "non";
        return;
      }
      departX = doigt.clientX;
      departY = doigt.clientY;
      departTemps = e.timeStamp;
      ecart = 0;
      etat = "indecis";
    };
    const mouvement = (e: TouchEvent) => {
      const doigt = e.touches[0];
      if (!doigt || etat === "non") return;
      const dx = doigt.clientX - departX;
      const dy = doigt.clientY - departY;
      if (etat === "indecis") {
        if (Math.abs(dx) > 8 && Math.abs(dx) >= Math.abs(dy)) etat = "non";
        else if (dy < -8) etat = "non";
        else if (dy > 8) etat = (zone.current?.scrollTop ?? 0) <= 0 ? "glisse" : "non";
      }
      if (etat !== "glisse") return;
      if (e.cancelable) e.preventDefault();
      ecart = Math.max(0, dy);
      element.style.transition = "none";
      element.style.transform = `translateY(${ecart}px)`;
    };
    const fin = (e: TouchEvent) => {
      if (etat !== "glisse") {
        etat = "non";
        return;
      }
      etat = "non";
      const vitesse = ecart / Math.max(1, e.timeStamp - departTemps);
      if (ecart > 110 || (ecart > 40 && vitesse > 0.5)) {
        fermer.current();
        return;
      }
      element.style.transition = "transform 200ms ease-out";
      element.style.transform = "";
    };

    element.addEventListener("touchstart", debut, { passive: true });
    element.addEventListener("touchmove", mouvement, { passive: false });
    element.addEventListener("touchend", fin);
    element.addEventListener("touchcancel", fin);
    return () => {
      element.removeEventListener("touchstart", debut);
      element.removeEventListener("touchmove", mouvement);
      element.removeEventListener("touchend", fin);
      element.removeEventListener("touchcancel", fin);
    };
  }, [feuille, zone]);
}

/** Fiche produit flottante : feuille qui monte du bas sur mobile, fenêtre centrée sur ordinateur. */
export function FicheProduit({
  reference,
  surFermer,
}: {
  /** Référence du produit lue dans l'adresse ; absente quand la fiche est fermée. */
  reference: string | undefined;
  surFermer: () => void;
}) {
  // La dernière référence reste affichée pendant l'animation de fermeture.
  const [affichee, setAffichee] = useState(reference);
  if (reference && reference !== affichee) setAffichee(reference);
  const feuille = useRef<HTMLDivElement>(null);
  const enFermeture = useRef(false);

  useEffect(() => {
    enFermeture.current = false;
  }, [reference]);

  const fermer = () => {
    if (enFermeture.current || !reference) return;
    enFermeture.current = true;
    surFermer();
  };

  return (
    <Dialogue.Root
      open={reference !== undefined}
      onOpenChange={(etat) => (etat ? undefined : fermer())}
    >
      <Dialogue.Portal>
        <Dialogue.Overlay className="site-fond fixed inset-0 bg-primary/50 duration-300 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialogue.Content
          ref={feuille}
          aria-describedby={undefined}
          data-testid="fiche-produit"
          // Le focus va sur la fiche elle-même : le lecteur d'écran annonce son titre, sans cadre sur la croix.
          onOpenAutoFocus={(evenement) => {
            evenement.preventDefault();
            feuille.current?.focus();
          }}
          className={cn(
            "fp duration-300",
            "data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom",
            "md:data-[state=closed]:fade-out-0 md:data-[state=closed]:slide-out-to-bottom-4 md:data-[state=open]:fade-in-0 md:data-[state=open]:slide-in-from-bottom-4",
          )}
        >
          {affichee ? (
            <Contenu
              key={affichee}
              reference={affichee}
              ouverte={reference !== undefined}
              feuille={feuille}
              surFermer={fermer}
            />
          ) : null}
        </Dialogue.Content>
      </Dialogue.Portal>
    </Dialogue.Root>
  );
}

function Contenu({
  reference,
  ouverte,
  feuille,
  surFermer,
}: {
  reference: string;
  ouverte: boolean;
  feuille: RefObject<HTMLDivElement | null>;
  surFermer: () => void;
}) {
  const { site, t,langue } = useSite();
  const client = useQueryClient();
  const panier = usePanier();
  const zone = useRef<HTMLDivElement>(null);
  const zoneTailles = useRef<HTMLDivElement>(null);
  useGlisserPourFermer(feuille, zone, surFermer);

  const carte = useMemo(() => carteEnMemoire(client, reference), [client, reference]);
  // Le stock est relu régulièrement tant que la fiche est ouverte : rien n'est réservé pour le client.
  const lecture = useQuery({
    ...requeteFiche(reference,langue),
    enabled: ouverte,
    refetchInterval: RELECTURE,
    refetchOnWindowFocus: true,
  });
  const derniereFiche = useRef<FichePublique | null>(null);
  if (lecture.data) derniereFiche.current = lecture.data;
  const fiche = lecture.data ?? derniereFiche.current;
  // Le serveur ne renvoie plus rien : le produit a été vendu ou retiré pendant la consultation.
  const disparu = lecture.data === null;

  const [choisie, setChoisie] = useState<string | null>(null);
  const [quantite, setQuantite] = useState(1);
  const [rappel, setRappel] = useState(false);

  useEffect(() => {
    if (!rappel) return;
    const attente = window.setTimeout(() => setRappel(false), 900);
    return () => window.clearTimeout(attente);
  }, [rappel]);

  // Avant la réponse du serveur, la catégorie se devine au début de la référence (« CH-012 » → « ch »).
  const code = reference.split("-")[0]?.toLowerCase() ?? "";
  const categorie = fiche
    ? site.categories.find((c) => c.id === fiche.categorieId)
    : site.categories.find((c) => c.code === code);
  const unique = categorie?.typeTaille === "unique";
  const pointures = categorie?.typeTaille === "pointures";
  const taille = unique ? (fiche?.tailles[0]?.taille ?? null) : choisie;
  const disponible =
    fiche && taille ? (fiche.tailles.find((x) => x.taille === taille)?.disponible ?? 0) : 0;
  const reste =
    fiche && taille ? resteAAjouter(disponible, quantiteDansPanier(panier, fiche.id, taille)) : 0;
  const nombre = Math.max(1, Math.min(quantite, reste));
  const vendu = disparu || (fiche !== null && taille !== null && disponible === 0);

  const nom = fiche?.nom ?? carte?.nom ?? "";
  const prixCentimes = fiche?.prixCentimes ?? carte?.prixCentimes ?? null;
  const photos = fiche ? fiche.photos : carte?.photo ? [carte.photo] : [];

  const ajouter = () => {
    if (!fiche || !taille || vendu || reste === 0) return;
    const courant = panierActuel();
    const nouveau = ajouterAuPanier(
        courant,
        {
          id: fiche.id,
          reference: fiche.reference,
          taille,
          nom: fiche.nom,
          prixCentimes: fiche.prixCentimes,
          photo: fiche.photos[0] ?? null,
        },
        nombre,
        disponible,
    );
    if (quantiteDansPanier(nouveau, fiche.id, taille) <= quantiteDansPanier(courant, fiche.id, taille)) return;
    enregistrerPanier(nouveau);
    setQuantite(1);
    notifAjout();
  };

  const rappelerLeChoix = () => {
    zoneTailles.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    setRappel(true);
  };

  let premiereLigne: string;
  let secondeLigne = "";
  let action: (() => void) | undefined;
  if (vendu) premiereLigne = t("fiche.vendu");
  else if (!fiche)
    // Le vrai stock n'est pas encore arrivé : le bouton montre déjà son texte, sans action.
    premiereLigne = t(
      unique || choisie ? "fiche.ajouter" : pointures ? "fiche.choisis_pointure" : "fiche.choisis_taille",
    );
  else if (!taille) {
    premiereLigne = t(pointures ? "fiche.choisis_pointure" : "fiche.choisis_taille");
    action = rappelerLeChoix;
  } else if (reste === 0) premiereLigne = t("fiche.deja");
  else {
    premiereLigne = t("fiche.ajouter");
    if (!unique)
      secondeLigne = t(pointures ? "fiche.ligne_pointure" : "fiche.ligne_taille", { taille });
    action = ajouter;
  }

  // Aucune information à montrer : le produit n'existe plus et la liste ne le connaît pas.
  if (disparu && !fiche && !carte) {
    return (
      <div className="fp-absent">
        <Dialogue.Title className="text-base font-semibold">
          {t("fiche.indisponible")}
        </Dialogue.Title>
        <Dialogue.Close className="inline-flex h-12 items-center rounded-full bg-primary px-8 text-base font-bold text-primary-foreground">
          {t("fiche.fermer")}
        </Dialogue.Close>
      </div>
    );
  }

  // Ligne grise sous le nom : la référence, puis le conseil ; « Dernière en 41 » quand il reste une seule pièce.
  const derniere = fiche !== null && taille !== null && disponible === 1;
  const precision = disparu
    ? t("fiche.indisponible")
    : unique
      ? derniere
        ? t("catalogue.derniere")
        : ""
      : derniere && taille
        ? t("fiche.derniere", { taille })
        : (fiche?.conseil ?? "");
  // La quantité apparaît seulement s'il reste plus d'une pièce à ajouter.
  const avecQuantite = fiche !== null && taille !== null && !vendu && reste > 1;
  // Avant la réponse du serveur, les tailles viennent du catalogue déjà chargé (sans quantité).
  const taillesAffichees =
    fiche?.tailles ??
    carte?.toutesTailles?.map((x) => ({ taille: x, disponible: carte.tailles.includes(x) ? 1 : 0 }));
  const nombreTailles = taillesAffichees?.length ?? 0;

  return (
    <>
      <span aria-hidden className="fp-poignee" />
      <Dialogue.Close aria-label={t("fiche.fermer")} className="fp-x">
        <X aria-hidden />
      </Dialogue.Close>

      <PhotosFiche
        key={fiche?.id ?? carte?.id ?? reference}
        photos={photos}
        nom={nom}
      />

      <div className="fp-pan">
        <div ref={zone} className="fp-defile">
          <TitreProduit nom={nom} balise="dialogue" className="fp-nom"/>
          <p className="fp-ref" data-testid="ligne-reference">
            {t("fiche.reference", { ref: reference })}
            {precision ? <span role="status"> · {precision}</span> : null}
          </p>
          {!unique && !disparu ? (
            taillesAffichees ? (
              <div
                ref={zoneTailles}
                role="group"
                aria-label={t(pointures ? "fiche.pointure" : "fiche.taille")}
                className={cn("fp-tailles", rappel && "rappel")}
                style={{ "--n": Math.min(5, Math.max(1, nombreTailles)) } as CSSProperties}
              >
                {taillesAffichees.map((x) => {
                  const epuisee = x.disponible === 0;
                  return (
                    <button
                      key={x.taille}
                      type="button"
                      disabled={epuisee}
                      aria-pressed={x.taille === choisie}
                      {...(epuisee
                        ? { "aria-label": t("fiche.epuisee", { taille: x.taille }) }
                        : {})}
                      onClick={() => {
                        setChoisie(x.taille);
                        setQuantite(1);
                      }}
                    >
                      {x.taille}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div aria-hidden className="fp-tailles">
                {[0, 1, 2, 3, 4].map((n) => (
                  <div key={n} className="fp-attente animate-pulse" />
                ))}
              </div>
            )
          ) : null}
        </div>

        <div className={cn("fp-bas", avecQuantite && "court")}>
          {avecQuantite ? (
            <div role="group" aria-label={t("fiche.quantite")} className="fp-q">
              <button
                type="button"
                aria-label={t("fiche.moins")}
                disabled={nombre <= 1}
                onClick={() => setQuantite(nombre - 1)}
              >
                −
              </button>
              <output data-testid="quantite" aria-live="polite">
                {nombre}
              </output>
              <button
                type="button"
                aria-label={t("fiche.plus")}
                disabled={nombre >= reste}
                onClick={() => setQuantite(nombre + 1)}
              >
                +
              </button>
            </div>
          ) : null}
          <button
            type="button"
            data-testid="bouton-fiche"
            disabled={!action}
            {...(action ? { onClick: action } : {})}
            className={cn("fp-cta", vendu && "vendu")}
          >
            <span aria-live="polite">
              {premiereLigne}
              {secondeLigne ? <small>{secondeLigne}</small> : null}
            </span>
            {prixCentimes !== null ? <i>{formaterPrix(prixCentimes * nombre)}</i> : null}
          </button>
        </div>
      </div>
    </>
  );
}

function PhotosFiche({
  photos,
  nom,
}: {
  photos: string[];
  nom: string;
}) {
  const { t } = useSite();
  const piste = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [rang, setRang] = useState(0);
  const actuelle = Math.min(rang, Math.max(0, photos.length - 1));
  const [apercu] = useState(() => photoDejaChargee(photos[0]));

  useEffect(() => {
    const r = rail.current;
    const miniature = r?.children[actuelle] as HTMLElement | undefined;
    if (r && miniature) r.scrollTo({ left: miniature.offsetLeft - (r.clientWidth - miniature.offsetWidth) / 2 });
  }, [actuelle, photos.length]);

  if (photos.length === 0) {
    return (
      <div className="fp-photos">
        <div className="fp-sans-photo">
          <ImageOff className="size-10" aria-hidden />
        </div>
      </div>
    );
  }

  return (
    <div className="fp-photos">
      <div
        ref={piste}
        data-testid="photos-fiche"
        onScroll={(e) => {
          const zone = e.currentTarget;
          if (zone.clientWidth === 0) return;
          const suivant = Math.round(zone.scrollLeft / zone.clientWidth);
          if (suivant !== rang) setRang(suivant);
        }}
        className="fp-piste"
      >
        {photos.map((photo, n) => (
          <div
            key={photo}
            className="fp-vue"
            {...(n === 0 && apercu
              ? { style: { backgroundImage: `url("${apercu}")`, backgroundSize: "cover", backgroundPosition: "center" } }
              : {})}
          >
            <PhotoProduit photo={photo} sizes="(min-width: 800px) 480px, 100vw"
              className="size-full" alt={n === 0 ? nom : ""}
              {...(n === 0 ? { fetchPriority: "high" as const } : { loading: n <= actuelle + 1 ? "eager" as const : "lazy" as const })} />
          </div>
        ))}
      </div>
      {photos.length > 1 ? (
        <>
          <div ref={rail} className="fp-minis" role="group" aria-label={t("fiche.photo", { n: actuelle + 1, total: photos.length })}>
            {photos.map((photo, n) => (
              <button
                key={photo}
                type="button"
                className="fp-mini"
                aria-pressed={n === actuelle}
                aria-label={t("fiche.photo", { n: n + 1, total: photos.length })}
                onClick={() => { const p = piste.current; if (p) p.scrollTo({ left: n * p.clientWidth }); }}
              >
                <PhotoProduit photo={photo} sizes="48px" className="size-full" alt="" />
              </button>
            ))}
          </div>
          <p className="sr-only" aria-live="polite">
            {t("fiche.photo", { n: actuelle + 1, total: photos.length })}
          </p>
        </>
      ) : null}
    </div>
  );
}
