import { Link } from "@tanstack/react-router";

import { plageDeTailles, type CarteCatalogue } from "@/lib/catalogue";
import { PhotoProduit } from "@/components/PhotoProduit";
import { formaterPrix } from "@/lib/produits";

import { TitreProduit } from "./TitreProduit";
import { useSite } from "./Site";

/** Carte d'un article : photo dans un cadre blanc carré, étiquette de prix, nom et tailles posés sur le fond. */
export function CarteProduit({
  produit,
  rang,
  surChoix,
}: {
  produit: CarteCatalogue;
  /** Place dans la liste : les premières photos se chargent tout de suite, les autres au défilement. */
  rang: number;
  surChoix?: () => void;
}) {
  const { t } = useSite();
  const plage = plageDeTailles(produit.tailles);
  const tailles = produit.unique
    ? ""
    : plage
      ? t("catalogue.tailles_de_a", plage)
      : produit.tailles.join(" · ");

  return (
    <Link
      from="/catalogue"
      to="/catalogue"
      search={(avant) => ({ ...avant, p: produit.reference })}
      resetScroll={false}
      {...(surChoix ? { onClick: surChoix } : {})}
      data-testid="carte-produit"
      className="ct"
    >
      <span className="ct-cadre">
        <PhotoProduit
          photo={produit.photo}
          className="ct-photo"
          iconeClassName="size-8"
          videClassName="ct-vide"
          sizes="(min-width: 900px) 300px, 50vw"
          {...(rang < 4 ? {} : { loading: "lazy" as const })}
          {...(rang < 2 ? { fetchPriority: "high" as const } : {})}
        >
          {produit.derniere ? <span className="ct-derniere">{t("catalogue.derniere")}</span> : null}
        </PhotoProduit>
        <span className="ct-prix">{formaterPrix(produit.prixCentimes)}</span>
      </span>
      <span className="ct-infos">
        <TitreProduit nom={produit.nom} className="ct-nom"/>
        {tailles&&<span className="ct-tailles">{tailles}</span>}
      </span>
    </Link>
  );
}

export function CarteEnAttente() {
  return (
    <div aria-hidden className="ct">
      <div className="ct-photo animate-pulse" />
      <div className="ct-infos">
        <div className="my-1 h-3 w-4/5 rounded-full bg-card" />
        <div className="mt-2 h-3 w-1/2 rounded-full bg-card" />
      </div>
    </div>
  );
}
