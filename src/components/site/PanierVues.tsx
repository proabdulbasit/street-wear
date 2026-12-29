import { TitreProduit } from "./TitreProduit";
import "./articles-panier.css";
import { Plus, Tag, X } from "lucide-react";
import { flushSync } from "react-dom";
import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";

import { motDe, type CategoriePublique } from "@/lib/catalogue";
import { PhotoProduit } from "@/components/PhotoProduit";
import type { BarrePack, CalculPanier, LignePanier } from "@/lib/panier";
import type { LogoBulle } from "@/lib/panier-affichage";
import { sourcesPhoto } from "@/lib/photos";
import { formaterPrix } from "@/lib/produits";
import { cn } from "@/lib/utils";

import { BullePanier } from "./BullePanier";
import { IconePanier, IconeScooter } from "./icones";
import { useSite } from "./Site";

/** Un article du panier, avec ce que le serveur en dit au moment de l'affichage. */
export type LigneVue = {
  ligne: LignePanier;
  categorie: CategoriePublique | undefined;
  /** Retiré du catalogue ou taille épuisée depuis l'ajout. */
  vendu: boolean;
  /** Prix du moment, lu sur le serveur. */
  prixCentimes: number;
};

/** Barre noire du pack : un rond par article, de la couleur d'accent quand il est dans le panier. */
export function BarreDuPack({
  barre,
  panier,
  surChoisir,
}: {
  barre: BarrePack;
  panier: readonly LignePanier[];
  /** Ouvre le choix de l'article manquant d'un rond. */
  surChoisir: (rond: BarrePack["ronds"][number]) => void;
}) {
  const { site, t, langue, nomCategorie } = useSite();
  const { pack, etat, ronds } = barre;
  const categorie = (id: string) => site.categories.find((c) => c.id === id);
  const manquant = ronds.find((rond) => rond.produit === null);
  const mot = (id: string) => {
    const c = categorie(id);
    if (!c) return "";
    return motDe(c, langue) || nomCategorie(c).toLowerCase();
  };
  const titre =
    etat === "complet"
      ? t("panier.pack_complet", { nom: pack.nom })
      : etat === "reste" && manquant
        ? t("panier.pack_reste", { mot: mot(manquant.categorieId), nom: pack.nom })
        : t("panier.pack_debut", {
            accroche: pack.accroche,
            nom: pack.nom,
            prix: formaterPrix(pack.prixCentimes),
          });

  return (
    <div data-testid="barre-pack" className={cn("pn-lot", etat === "complet" && "gagne")}>
      <div className="pn-lot-txt">
        <span aria-live="polite">{titre}</span>
        {etat === "complet" ? (
          barre.remiseCentimes > 0 ? (
            <b>− {formaterPrix(barre.remiseCentimes)}</b>
          ) : null
        ) : manquant ? (
          <button type="button" onClick={() => surChoisir(manquant)}>
            {t("panier.pack_choisir")}
          </button>
        ) : null}
      </div>
      <div className="pn-etapes">
        {ronds.map((rond, rang) => {
          const c = categorie(rond.categorieId);
          const nom = c ? nomCategorie(c) : "";
          const photo = rond.produit ? panier.find((l) => l.id === rond.produit)?.photo : null;
          const fait = rond.produit !== null;
          const suivant = ronds[rang + 1];
          const apres = suivant ? suivant.produit !== null : false;
          return (
            <div key={rang} className="contents">
              <button
                type="button"
                data-fait={fait}
                disabled={fait}
                onClick={() => surChoisir(rond)}
                aria-label={t(fait ? "panier.pack_rond_ok" : "panier.pack_rond", { nom })}
                className={cn("pn-etape", fait && "ok")}
              >
                {photo ? (
                  <img
                    {...sourcesPhoto(photo, "44px")}
                    alt=""
                    width={44}
                    height={44}
                    decoding="async"
                  />
                ) : fait ? null : (
                  <Plus className="pn-i" aria-hidden />
                )}
              </button>
              {suivant ? (
                <div className="pn-trait" aria-hidden>
                  <i
                    style={{
                      width: fait && apres ? "100%" : fait || apres ? "50%" : "0",
                      marginLeft: !fait && apres ? "50%" : "0",
                    }}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LigneArticle({
  vue,
  surRetirer,
  surRemplacer,
}: {
  vue: LigneVue;
  surRetirer: () => void;
  surRemplacer: () => void;
}) {
  const { t } = useSite();
  const { ligne, categorie, vendu } = vue;
  const taille =
    categorie?.typeTaille === "unique"
      ? ""
      : t(categorie?.typeTaille === "tailles" ? "panier.taille" : "panier.pointure", {
          taille: ligne.taille,
        });
  return (
    <li data-testid="ligne-panier" className={cn("ap-ligne", vendu && "out")}>
      <PhotoProduit photo={ligne.photo} sizes="46px" className="ap-photo" loading="lazy" />
      <div className="ap-texte">
        <TitreProduit nom={ligne.nom} balise="strong"/>
        {(taille||ligne.quantite>1)&&<span className="pn-detail">
          {taille}
          {ligne.quantite > 1 ? `${taille?" · ":""}${t("panier.quantite", { n: ligne.quantite })}` : ""}
        </span>}
        {vendu ? (
          <>
            <div className="pn-absent">{t("panier.indisponible")}</div>
            <button type="button" className="pn-remplace" onClick={surRemplacer}>
              {t("panier.remplacer")}
            </button>
          </>
        ) : null}
      </div>
      {vendu ? null : <b className="ap-prix">{formaterPrix(vue.prixCentimes * ligne.quantite)}</b>}
      <button type="button" className="ap-croix" onClick={surRetirer} aria-label={t("panier.retirer", { nom: ligne.nom })}><X aria-hidden /></button>
    </li>
  );
}

/** L'article est montré entier dans la case, quelle que soit l'ancienne option de cadrage. */
function PhotoManque({ ligne }: { ligne: LignePanier | undefined }) {
  return <PhotoProduit photo={ligne?.photo ?? null} sizes="160px" className="manque-photo" ajustement="entier" />;
}

/**
 * Livraison sous le minimum : « Il te manque 1 article », la photo du dernier article et une case à remplir.
 * Minimum atteint : la photo du nouvel article remplit la case, puis le bloc se replie après 1 seconde.
 */
function ManqueLivraison({
  manque,
  minimum,
  lignes,
  surAjouter,
}: {
  manque: number;
  minimum: number;
  lignes: readonly LignePanier[];
  surAjouter: () => void;
}) {
  const { t } = useSite();
  const derniere = lignes[lignes.length - 1];
  const [phase, setPhase] = useState<"ouvert" | "rempli" | "replie" | "ferme">(
    manque > 0 ? "ouvert" : "ferme",
  );
  // Ce que le bloc montrait juste avant d'être rempli : gardé le temps de la fermeture.
  const [fige, setFige] = useState({ n: Math.max(1, manque), gauche: derniere });
  const avant = useRef(manque);

  useEffect(() => {
    if (manque > 0) setFige({ n: manque, gauche: derniere });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manque, derniere?.id, derniere?.taille]);

  useEffect(() => {
    const etait = avant.current;
    avant.current = manque;
    if (manque > 0) {
      setPhase("ouvert");
      return;
    }
    if (etait < 1) return;
    setPhase("rempli");
    const replier = window.setTimeout(() => setPhase("replie"), 1000);
    const fermer = window.setTimeout(() => setPhase("ferme"), 1350);
    return () => {
      window.clearTimeout(replier);
      window.clearTimeout(fermer);
    };
  }, [manque]);

  const atteint = manque < 1;
  // Juste après l'ajout, le bloc reste affiché tel quel avec la nouvelle photo.
  const visible = !atteint || phase !== "ferme";
  const n = atteint ? fige.n : manque;

  return (
    <>
      {visible ? (
        <div
          className={cn("manque", atteint && phase === "replie" && "replie")}
          data-testid="manque-livraison"
        >
          <div>
            <p className="manque-titre" aria-live="polite">
              {t(n === 1 ? "panier.manque_un" : "panier.manque_plusieurs", { n })}
            </p>
            <div className="manque-cases">
              <PhotoManque ligne={atteint ? fige.gauche : derniere} />
              {atteint ? (
                <PhotoManque ligne={derniere} />
              ) : (
                <button type="button" className="manque-ajout" onClick={surAjouter}>
                  <b aria-hidden>+</b>
                  {t(n === 1 ? "panier.manque_ajout_un" : "panier.manque_ajout_plusieurs", { n })}
                </button>
              )}
            </div>
            <p className="manque-note">{t("panier.livraison_debut", { min: minimum })}</p>
          </div>
        </div>
      ) : null}
      {atteint && (phase === "replie" || phase === "ferme") ? (
        <p className="pn-note" data-testid="livraison-note">
          {t("panier.livraison_note")}
        </p>
      ) : null}
    </>
  );
}

/** « Retrait ou livraison ? » puis « À quel nom ? ». Champs de livraison partagés entre téléphone et ordinateur. */
export function Recuperation({
  modes,
  mode,
  villes,
  ville,
  manque,
  minimum,
  lignes,
  prenom,
  precision,
  precisionOuverte,
  zoneVilles,
  champPrenom,
  champPostal, codePostal, erreurPostal, surPostal, surVerifierPostal,
  surMode,
  surVille,
  surAjouter,
  surPrenom,
  surPrecision,
  surOuvrirPrecision,
}: {
  modes: ("retrait" | "livraison")[];
  mode: "retrait" | "livraison" | null;
  villes: { id: string; nom: string }[];
  ville: string | null;
  /** Pièces qui manquent encore pour une livraison ; 0 quand le minimum est atteint. */
  manque: number;
  minimum: number;
  lignes: readonly LignePanier[];
  prenom: string;
  precision: string;
  precisionOuverte: boolean;
  zoneVilles: RefObject<HTMLDivElement | null>;
  champPrenom: RefObject<HTMLInputElement | null>;
  champPostal:RefObject<HTMLInputElement|null>;codePostal:string;erreurPostal:string;surPostal:(v:string)=>void;surVerifierPostal:()=>void;
  surMode: (mode: "retrait" | "livraison") => void;
  surVille: (id: string) => void;
  /** Ouvre la fenêtre de choix d'un article. */
  surAjouter: () => void;
  surPrenom: (valeur: string) => void;
  surPrecision: (valeur: string) => void;
  surOuvrirPrecision: () => void;
}) {
  const { t } = useSite();
  const champPrecision = useRef<HTMLTextAreaElement>(null);

  return (
    <>
      {mode ? (
        <section aria-labelledby="titre-recuperation">
          <h2 id="titre-recuperation" className="pn-titre">
            {t("panier.recuperer")}
          </h2>
          <div className="pn-mode" role="group" aria-labelledby="titre-recuperation">
            {modes.map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => surMode(m)}>
                {m === "retrait" ? <IconePanier /> : <IconeScooter />}
                <span>{t(m === "retrait" ? "panier.retrait" : "panier.livraison")}</span>
              </button>
            ))}
          </div>
          {mode==="livraison"?<div className="pn-livraison-champs" data-testid="champs-livraison">
            <label className="pn-champ">{t("panier.code_postal")}<input ref={champPostal} type="text" inputMode="numeric" maxLength={4} autoComplete="postal-code" required value={codePostal} onChange={e=>surPostal(e.target.value)} onBlur={surVerifierPostal} aria-invalid={!!erreurPostal} aria-describedby={erreurPostal?"erreur-code-postal":undefined}/></label>
            {erreurPostal?<p className="pn-note non" id="erreur-code-postal" role="alert">{erreurPostal}</p>:null}
          </div>:null}
          {mode === "retrait" ? (
            <>
              <div
                ref={zoneVilles}
                className="pn-villes"
                role="group"
                aria-label={t("panier.choisis_ville")}
              >
                {villes.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className="pn-ville"
                    aria-pressed={v.id === ville}
                    onClick={() => surVille(v.id)}
                  >
                    {v.nom}
                  </button>
                ))}
              </div>
              <p className="pn-note">{t("panier.retrait_note")}</p>
            </>
          ) : (
            <ManqueLivraison
              manque={manque}
              minimum={minimum}
              lignes={lignes}
              surAjouter={surAjouter}
            />
          )}
        </section>
      ) : null}

      <section aria-labelledby="pn-nom">
        <h2 id="pn-nom" className="pn-titre">
          {t("panier.nom")}
        </h2>
        <label className="pn-champ" style={{ marginTop: 0 }}>
          {t("panier.prenom")}
          <input
            ref={champPrenom}
            value={prenom}
            onChange={(e) => surPrenom(e.target.value)}
            autoComplete="given-name"
            enterKeyHint="done"
            maxLength={30}
          />
        </label>
        {precisionOuverte ? (
          <label className="pn-champ">
            {t("panier.precision")}
            <textarea
              ref={champPrecision}
              value={precision}
              onChange={(e) => surPrecision(e.target.value.slice(0, 140))}
              maxLength={140}
              placeholder={t("panier.precision_exemple")}
            />
          </label>
        ) : (
          <button
            type="button"
            className="pn-lien"
            onClick={() => {
              surOuvrirPrecision();
            }}
          >
            {t("panier.precision_ouvrir")}
          </button>
        )}
      </section>
    </>
  );
}

/** Saisie du code dans la partie défilante, indépendante de Commander. */
export function CodePromo({ calcul, nomDuPack, message, verification, surCode, surRetirerCode, surEffacerMessage }: {
  calcul: CalculPanier;
  nomDuPack: string;
  message: string;
  verification: boolean;
  surCode: (code: string) => void;
  surRetirerCode: () => void;
  surEffacerMessage: () => void;
}) {
  const { t } = useSite();
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState("");
  const champ = useRef<HTMLInputElement>(null);
  const lien = useRef<HTMLButtonElement>(null);
  const code = calcul.code;

  useEffect(() => {
    if (code) {
      setSaisie("");
      setOuvert(false);
    }
  }, [code]);

  const envoyer = (evenement: FormEvent) => {
    evenement.preventDefault();
    if (saisie.trim() === "") {
      return;
    }
    surCode(saisie);
  };

  return (
    <div className="pn-promo-saisie">
      <>
          {code ? (
            <div className="pn-code mis" data-testid="code-applique">
              <em>{code.code}</em>
              {code.remiseCentimes > 0 ? <b>− {formaterPrix(code.remiseCentimes)}</b> : null}
              <button
                type="button"
                aria-label={t("panier.code_retirer")}
                onClick={() => {
                  surRetirerCode();
                }}
              >
                <X aria-hidden />
              </button>
            </div>
          ) : ouvert ? (
            <form
              className="pn-code"
              onSubmit={envoyer}
              // La case se referme si elle reste vide.
              onBlur={(e) => {
                if (saisie.trim() === "" && !e.currentTarget.contains(e.relatedTarget)) {
                  setOuvert(false);
                  surEffacerMessage();
                }
              }}
            >
              <input
                ref={champ}
                value={saisie}
                onChange={(e) => {
                  setSaisie(e.target.value);
                  surEffacerMessage();
                }}
                aria-label={t("panier.code")}
                placeholder={t("panier.code")}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={20}
              />
              <button type="submit" disabled={verification}>
                {t("panier.code_ok")}
              </button>
            </form>
          ) : (
            <button
              ref={lien}
              type="button"
              className="pn-ouvre-code"
              onClick={() => {
                flushSync(() => setOuvert(true));
                champ.current?.focus();
              }}
            >
              <Tag aria-hidden />
              {t("panier.code_ouvrir")}
            </button>
          )}
          {code?.refuse ? (
            <p className="pn-note" role="status">
              {t("panier.code_sans_cumul", { nom: nomDuPack })}
            </p>
          ) : message ? (
            <p className="pn-note non" role="status" data-testid="message-code">
              {message}
            </p>
          ) : null}
        </>
    </div>
  );
}

/** Barre stable : remises et bouton de commande seulement. */
export function ZoneBas({ zone, calcul, bulle, textePieces, occupe, surBouton }: {
  zone: RefObject<HTMLDivElement | null>;
  calcul: CalculPanier;
  bulle: { gauche: string; droite: string; logo: LogoBulle };
  textePieces: string;
  occupe: boolean;
  surBouton: () => void;
}) {
  return (
    <div ref={zone} className="pn-barre bs-zone" data-testid="zone-bas">
      {calcul.packs.length > 0 ? (
        <div className="pn-compte" data-testid="remises">
          {calcul.packs.map((pack) => (
            <div key={pack.id}>
              <span>{pack.fois > 1 ? `${pack.nom} × ${pack.fois}` : pack.nom}</span>
              <span>− {formaterPrix(pack.remiseCentimes)}</span>
            </div>
          ))}
        </div>
      ) : null}
      <BullePanier
        gauche={bulle.gauche}
        droite={bulle.droite}
        prix={calcul.totalCentimes / 100}
        pieces={calcul.pieces}
        textePieces={textePieces}
        formatPrix={(euros) => formaterPrix(Math.round(euros * 100))}
        logo={bulle.logo}
        onClick={surBouton}
        disabled={occupe}
      />
    </div>
  );
}
