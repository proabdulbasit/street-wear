import type { AccueilPublic, BullePublique } from "@/lib/accueil";
import { memo } from "react";
import { selonLangue } from "@/lib/catalogue";
import { formaterPrix } from "@/lib/produits";
import { cn } from "@/lib/utils";

import { Bulle } from "./Bulle";
import { CarrouselPromos } from "./CarrouselPromos";
import { useSite } from "./Site";

/** Titre et sous-titre d'une bulle dans la langue du visiteur ; le français sert de secours. */
function useTextesBulle() {
  const { langue } = useSite();
  return (bulle: BullePublique) => ({
    titre: selonLangue(langue, bulle.titre, bulle.titreNl, bulle.titreEn),
    sousTitre: selonLangue(langue, bulle.sousTitre, bulle.sousTitreNl, bulle.sousTitreEn),
  });
}

/** Les promos de l'accueil ; la même zone s'affiche en haut du catalogue. */
export const Promos = memo(function Promos({ promos, variante }: { promos: readonly BullePublique[]; variante?: "catalogue" }) {
  const { t } = useSite();
  const textes = useTextesBulle();
  return (
    <CarrouselPromos
      nom={t("accueil.promos")}
      titres={promos.map((promo) => textes(promo).titre)}
      textes={{
        precedente: t("accueil.promo_precedente"),
        suivante: t("accueil.promo_suivante"),
        numero: (n, titre) => t("accueil.promo_numero", { n, titre }),
      }}
      {...(variante ? { variante } : {})}
    >
      {promos.map((promo, rang) => {
        const { titre, sousTitre } = textes(promo);
        return (
          <Bulle
            key={promo.id}
            promo
            prioritaire={rang===0}
            conserverDefilement={variante === "catalogue"}
            titre={titre}
            {...(sousTitre ? { sousTitre } : {})}
            {...(promo.prixCentimes !== null ? { prix: formaterPrix(promo.prixCentimes) } : {})}
            {...(promo.reglages ? {reglages:promo.reglages,prix:promo.reglages.prix_texte??(promo.prixCentimes!==null?formaterPrix(promo.prixCentimes):"")} : {})}
            couleur={promo.couleur}
            typePhoto={promo.typePhoto}
            photos={promo.photos}
            lien={promo.lien}
          />
        );
      })}
    </CarrouselPromos>
  );
});

/**
 * Accueil : sur mobile, une mosaïque qui remplit l'écran sans défilement (promo en haut, catégories dessous) ;
 * sur ordinateur, la promo sur toute la largeur puis les catégories côte à côte.
 */
export function Accueil({ accueil }: { accueil: AccueilPublic }) {
  const { t } = useSite();
  const textes = useTextesBulle();
  const { promos, categories } = accueil;
  const uneZone = promos.length === 0 || categories.length === 0;

  return (
    <main className={cn("accueil", uneZone && "une-zone")}>
      <Promos promos={promos} />
      {categories.length > 0 ? (
        <section className="cats" aria-label={t("accueil.categories")} data-n={categories.length}>
          {categories.map((bulle) => {
            const { titre, sousTitre } = textes(bulle);
            return (
              <Bulle
                key={bulle.id}
                promo={false}
                titre={titre}
                {...(sousTitre ? { sousTitre } : {})}
                {...(bulle.reglages ? {reglages:bulle.reglages,prix:bulle.reglages.prix_texte??""} : {})}
                couleur={bulle.couleur}
                typePhoto={bulle.typePhoto}
                photos={bulle.photos}
                lien={bulle.lien}
              />
            );
          })}
        </section>
      ) : null}
    </main>
  );
}
