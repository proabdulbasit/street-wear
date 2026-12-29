import type { CSSProperties } from "react";
import { LANGUE_DEPART } from "@/lib/catalogue";
import { phraseBarre, photoRond, texteBarre, type ReglagesBarre } from "@/lib/barres-panier";
import type { Promo } from "@/lib/promos";
import "./barres-promo.css";

// Exemple : { chaussures: { un: "une paire", plusieurs: "paires" }, sacs: { un: "un sac", plusieurs: "sacs" } }
export type Mots = Record<string, { un: string; plusieurs: string }>;

const euros = (centimes: number) =>
  (centimes / 100).toLocaleString("fr-BE", { minimumFractionDigits: centimes % 100 ? 2 : 0 }) + "\u00a0€";

type Traduire=(cle:string,v?:Record<string,string|number>)=>string;
function aide(promo: Promo, mots: Mots, prixMeilleur:string,t:Traduire,r:ReglagesBarre,langue:"fr"|"nl"|"en") {
  if (promo.fois) return phraseBarre(r,"gagne",langue,euros(promo.remise),t("panier.promo.gagne",{prix:euros(promo.remise)}));
  if(promo.cases.every(c=>c.unite))return texteBarre(r,"meilleur",langue,prixMeilleur);
  const manque = new Map<string, number>();
  promo.cases.forEach((c) => !c.unite && manque.set(c.categorieId, (manque.get(c.categorieId) ?? 0) + 1));
  const liste = [...manque].map(([id, n]) => (n === 1 ? mots[id]!.un : n + " " + mots[id]!.plusieurs));
  const articles=liste.length>1?liste.slice(0,-1).join(", ")+" "+t("general.et")+" "+liste[liste.length-1]:(liste[0]??"");
  return phraseBarre(r,"ajouter",langue,articles,t("panier.promo.ajouter",{articles}));
}

export function BarresPromo({ promos, mots, onChoisir, prixMeilleur,t,reglages={},langue=LANGUE_DEPART,onEditer }: {
  reglages?: Record<string,ReglagesBarre>;
  langue?: "fr"|"nl"|"en";
  onEditer?: (id:string)=>void;
  prixMeilleur:string;
  t:Traduire;
  promos: Promo[];
  mots: Mots;
  onChoisir: (categorieId: string, packId: string) => void;
}) {
  const visibles = promos.filter((p) => p.visible && reglages[p.pack.id]?.visible!==false).sort((a,b)=>(reglages[a.pack.id]?.ordre??promos.indexOf(a))-(reglages[b.pack.id]?.ordre??promos.indexOf(b)));
  if (!visibles.length) return null;
  return (
    <div className="bp-liste">
      {visibles.map((promo) => {
        const r=reglages[promo.pack.id]??{};
        const style:CSSProperties={...Object.fromEntries(Object.entries(r).filter(([k])=>["fond","texte","accent","vide"].includes(k)).map(([k,v])=>["--bp-"+k,v])),...Object.fromEntries(Object.entries(r).filter(([k])=>["tailleNom","taillePhrase","tailleRonds","arrondi","hauteur"].includes(k)).map(([k,v])=>["--bp-"+k,v+"px"]))};
        const gagne = promo.fois > 0;
        const premier = promo.cases.find((c) => !c.unite);
        return (
          <div key={promo.pack.id} style={style} data-disposition={r.disposition??"droite"} data-pack={promo.pack.id} className={"bp-barre" + (gagne ? " bp-gagne" : "")}>
            <button type="button" tabIndex={onEditer?-1:0} className="bp-mots" disabled={gagne || !premier}
              onClick={() => premier && onChoisir(premier.categorieId, promo.pack.id)}>
              <strong>{texteBarre(r,"nom",langue,promo.pack.nom)}{gagne ? " ✓" : " · " + euros(promo.pack.prix)}</strong>
              <small aria-live="polite">{aide(promo, mots, prixMeilleur,t,r,langue)}</small>
            </button>
            <div className="bp-ronds">
              {promo.cases.map((c, i) => (
                <button key={i} type="button" tabIndex={onEditer?-1:0} className={"bp-rond" + (c.unite ? " bp-ok" : "")} disabled={!!c.unite}
                  aria-label={t(c.unite?"panier.promo.ajoute":"panier.promo.choisir",{article:mots[c.categorieId]!.un})}
                  onClick={() => onChoisir(c.categorieId, promo.pack.id)}>
                  <span><img src={photoRond(c,r)||undefined} alt="" width={38} height={38} draggable={false} /></span>
                </button>
              ))}
            </div>
            {onEditer&&<button type="button" className="bp-editer" aria-label={"Modifier "+promo.pack.nom} onClick={()=>onEditer(promo.pack.id)}/>}
          </div>
        );
      })}
    </div>
  );
}
