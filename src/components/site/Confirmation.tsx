import {SelecteurLangue} from "./SelecteurLangue";
import { TitreProduit } from "./TitreProduit";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";

import { lienDeCommande } from "@/lib/commande.functions";
import { PhotoProduit } from "@/components/PhotoProduit";
import { formaterPrix } from "@/lib/produits";

import { IconePanier, IconeScooter } from "./icones";
import { confirmationActuelle, type Confirmation as CommandeEnvoyee } from "./panier-appareil";
import { useSite } from "./Site";

/** Au retour de WhatsApp : la commande envoyée, gardée seulement le temps de la visite. */
export function Confirmation() {
  const { t } = useSite();
  const navigate = useNavigate();
  const demanderLien = useServerFn(lienDeCommande);
  // La commande se lit sur l'appareil : rien n'est affiché avant cette lecture.
  const [commande, setCommande] = useState<CommandeEnvoyee | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    const gardee = confirmationActuelle();
    if (gardee) {
      setCommande(gardee);
    } else void navigate({ to: "/catalogue", replace: true });
  }, [navigate]);

  if (!commande) return <div className="pn" />;
  const { recap, cle } = commande;

  const rouvrir = async () => {
    if (occupe) return;
    setOccupe(true);
    setErreur(false);
    try {
      // Le lien est refait par le serveur : même message, numéro du moment.
      const { lien } = await demanderLien({ data: { cle } });
      if (lien) window.location.assign(lien);
      else setErreur(true);
    } catch {
      setErreur(true);
    } finally {
      setOccupe(false);
    }
  };

  return (
    <div className="pn" data-testid="page-confirmation">
      <div className="flex justify-end px-4"><SelecteurLangue/></div>
      <main className="pn-defile pn-conf">
        <h2 data-testid="titre-confirmation">
          {t("confirmation.titre", { numero: recap.numero })}
        </h2>
        <p>{t("confirmation.texte")}</p>
        <ul>
          {recap.lignes.map((ligne) => (
            <li
              key={`${ligne.reference}-${ligne.taille ?? ""}`}
              className="pn-ligne"
              data-testid="ligne-confirmation"
            >
              <PhotoProduit photo={ligne.photo} sizes="72px" className="pn-photo" loading="lazy" />
              <div>
                <TitreProduit nom={ligne.nom} balise="strong"/>
                {(ligne.taille!==null||ligne.quantite>1)&&<span className="pn-detail">
                  {ligne.taille === null
                    ? ""
                    : t(ligne.genre === "tailles" ? "panier.taille" : "panier.pointure", {
                        taille: ligne.taille,
                      })}
                  {ligne.quantite > 1 ? `${ligne.taille?" · ":""}${t("panier.quantite", { n: ligne.quantite })}` : ""}
                </span>}
              </div>
              <b>{formaterPrix(ligne.prixCentimes * ligne.quantite)}</b>
            </li>
          ))}
        </ul>
        <div className="pn-conf-compte" data-testid="compte-confirmation">
          {recap.packs.map((pack) => (
            <div key={pack.nom}>
              <span>{pack.fois > 1 ? `${pack.nom} × ${pack.fois}` : pack.nom}</span>
              <span>− {formaterPrix(pack.remiseCentimes)}</span>
            </div>
          ))}
          {recap.code ? (
            <div>
              <span>{t("panier.code_ligne", { code: recap.code.code })}</span>
              <span>− {formaterPrix(recap.code.remiseCentimes)}</span>
            </div>
          ) : null}
          <div className="total">
            <span>{t("confirmation.total")}</span>
            <span data-testid="total-confirmation">{formaterPrix(recap.totalCentimes)}</span>
          </div>
        </div>
        <p className="pn-conf-lieu" data-testid="lieu-confirmation">
          {recap.mode === "livraison" ? <IconeScooter /> : <IconePanier />}
          {recap.mode === "livraison"
            ? t("panier.livraison")
            : t("confirmation.retrait", { ville: recap.ville ?? "" })}
        </p>
        {recap.mode==="livraison"&&recap.codePostal?<p className="pn-note">{recap.codePostal}</p>:null}
        {recap.mode === "livraison" ? (
          <p className="pn-note">{t("confirmation.livraison_note")}</p>
        ) : null}
        {erreur ? (
          <p className="pn-note non" role="alert">
            {t("confirmation.erreur")}
          </p>
        ) : null}
      </main>
      <div className="pn-conf-boutons">
        <button
          type="button"
          className="pn-cta simple"
          aria-disabled={occupe}
          onClick={() => void rouvrir()}
        >
          {t("confirmation.rouvrir")}
        </button>
        <Link to="/catalogue" className="pn-cta simple clair">
          {t("confirmation.retour")}
        </Link>
      </div>
    </div>
  );
}
