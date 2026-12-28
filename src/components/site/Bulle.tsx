import { Link } from "@tanstack/react-router";
import { useEffect, useRef, type CSSProperties, type ReactNode, type PointerEvent } from "react";

import {
  COULEURS_BULLE,
  decouperTitre,
  placerArticles,
  type CouleurBulle,
  type LienBulle,
  type PhotoBulle,
  type TypePhoto,
} from "@/lib/accueil";
import type { VisuelsBulle } from "@/lib/accueil-editeur";
import { filtreVisuel } from "@/lib/bulle-visuel";
import { sourcesPhoto, adressePhoto } from "@/lib/photos";

import { inscrireCycle } from "./bulles-cycle";
import { inscrireBulle, securiserBulle } from "./bulles-moteur";

type Variables = CSSProperties & Record<`--${string}`, string | number>;

/**
 * Une bulle flottante : toute la surface est cliquable, sans bouton à l'intérieur.
 * Les couches, de l'arrière vers l'avant : décor, (photo), sol, rayon, halo, poussière fine,
 * ombres, articles, dégradé du bas, grosse poussière, reflet, voile de révélation, puis prix et titre.
 */
export function Bulle({
  titre,
  sousTitre,
  prix,
  couleur,
  typePhoto,
  photos,
  lien,
  promo,
  reglages,
  edition,
  animer = true,
  conserverDefilement = false,
  prioritaire = false,
}: {
  titre: string;
  sousTitre?: string;
  /** Prix déjà écrit, par exemple « 120 € ». */
  prix?: string;
  couleur: CouleurBulle;
  typePhoto: TypePhoto;
  photos: readonly PhotoBulle[];
  /** Absent dans l'aperçu du panel : la bulle n'est alors pas un lien. */
  lien?: LienBulle;
  /** Bulle large d'une promo (vrai) ou bulle de catégorie (faux) : la place des articles en dépend. */
  promo: boolean;
  reglages?: VisuelsBulle;
  animer?: boolean;
  conserverDefilement?: boolean;
  prioritaire?: boolean;
  edition?: {selection:string;choisir:(chemin:string)=>void;debut:()=>void;fin:()=>void;deplacer:(chemin:string,x:number,y:number)=>void;supprimer:(chemin:string)=>void};
}) {
  const element = useRef<HTMLElement | null>(null);
  const plein = photos.find(p => reglages?.objets?.[p.chemin]?.remplir) ?? (typePhoto==='decor' && photos[0] && Object.keys(reglages?.objets?.[photos[0].chemin]??{}).length ? photos[0] : undefined);
  const decor = !plein && typePhoto === "decor" ? photos[0] : undefined;
  const bases = placerArticles(photos, promo);
  const articles = decor ? [] : Object.keys(reglages?.objets??{}).length || photos.length>3 ? photos.filter(p=>p!==plein).map((p,i)=>{const base=bases.find(a=>a.chemin===p.chemin)??{chemin:p.chemin,x:50,y:40,l:60,r:0,z:i+1,prof:8,d:6,sol:80,loin:false};const o=reglages?.objets?.[p.chemin];return {...base,x:o?.x??base.x,y:o?.y??base.y,l:o?.taille??base.l,r:o?.rotation??base.r,z:o?.ordre??base.z,loin:o?false:base.loin};}) : bases;
  // Le moteur est rebranché quand le nombre de couches change (aperçu du panel).
  const couches = `${typePhoto}-${photos.length}-${Boolean(lien)}-${Boolean(plein)}`;

  useEffect(() => {
    if (!element.current) return;
    const retirer=inscrireBulle(element.current, { pause: !!edition && !animer, densite: reglages?.poussiere ?? 50 });
    const retirerCycle=edition?()=>{}:inscrireCycle(element.current,promo);
    return()=>{retirerCycle();retirer();};
  }, [couches, animer, reglages?.poussiere, promo, !!edition]);

  useEffect(()=>{if(!decor)return;const photo=new Image();photo.onerror=()=>{if(element.current)securiserBulle(element.current);};photo.src=adressePhoto(decor.chemin,1400);return()=>{photo.onerror=null;};},[decor?.chemin]);
  const [c1, c2, halo] = COULEURS_BULLE[couleur];
  const mots = decouperTitre(titre);
  const plusLong = Math.max(1, ...mots.map((mot) => mot.lettres.length));
  const total = Math.max(1, titre.trim().length);
  // --long : lettres du mot le plus long ; --total : lettres du titre. Ils réduisent un titre long pour
  // qu'il tienne sur deux lignes sans passer sur les articles.
  const style: Variables = { "--c1": reglages?.bords??c1, "--c2": reglages?.fond??c2, "--halo": reglages?.lumiere??halo, "--long": plusLong, "--total": total };
  const classe = decor || plein ? "bulle avecphoto" : "bulle";
  function controles(chemin:string) {
    if(!edition)return {};
    const deplacer=(e:PointerEvent<HTMLElement>)=>{const r=element.current?.getBoundingClientRect();if(r)edition.deplacer(chemin,Math.max(0,Math.min(100,(e.clientX-r.left)/r.width*100)),Math.max(0,Math.min(100,(e.clientY-r.top)/r.height*100)));};
    return {onPointerDown:(e:PointerEvent<HTMLElement>)=>{e.preventDefault();e.stopPropagation();edition.choisir(chemin);edition.debut();e.currentTarget.setPointerCapture(e.pointerId);},onPointerMove:(e:PointerEvent<HTMLElement>)=>{if(e.currentTarget.hasPointerCapture(e.pointerId))deplacer(e);},onPointerUp:(e:PointerEvent<HTMLElement>)=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){deplacer(e);e.currentTarget.releasePointerCapture(e.pointerId);}edition.fin();},onClick:()=>edition.choisir(chemin)};
  }
  const imageStyle=(chemin:string):CSSProperties=>{const o=reglages?.objets?.[chemin];return o?{maxHeight:"none",filter:`blur(calc(${o.flou??0} * 0.05cqmin)) brightness(${1-(o.assombrir??0)/100})`,transform:o.miroir?"scaleX(-1)":undefined}:{};};
  const nomComplet = [titre, sousTitre, prix].filter(Boolean).join(", ");

  const contenu: ReactNode = (
    <>
      <span className="scene" aria-hidden="true">
        {!plein && <span className="fond" />}
        {plein && <img fetchPriority={prioritaire?"high":"auto"} loading={prioritaire?"eager":"lazy"} width={plein.largeur} height={plein.hauteur} data-testid="photo-remplir" onError={()=>{if(element.current)securiserBulle(element.current);}} {...sourcesPhoto(plein.chemin,"100vw")} alt="" draggable={false} {...controles(plein.chemin)} style={{...imageStyle(plein.chemin),position:"absolute",inset:0,width:"100%",height:"100%",objectFit:"cover",objectPosition:`${reglages?.objets?.[plein.chemin]?.x??50}% ${reglages?.objets?.[plein.chemin]?.y??50}%`,transform:`scale(${(reglages?.objets?.[plein.chemin]?.zoom??100)/100}) scaleX(${reglages?.objets?.[plein.chemin]?.miroir?-1:1})`,transformOrigin:reglages?.objets?.[plein.chemin]?.miroir?"50% 50%":`${reglages?.objets?.[plein.chemin]?.x??50}% ${reglages?.objets?.[plein.chemin]?.y??50}%`,touchAction:edition?"none":undefined}}/>}
        {decor ? (
          <span className="photo arrive" style={{ "--n": 0 } as Variables}>
            <span
              className="cadre"
              style={
                {
                  "--img": `url(${adressePhoto(decor.chemin, 1400)})`,
                  "--cx": decor.x,
                  "--cy": decor.y,
                  "--zoom": decor.zoom,
                  "--ratio": decor.ratio,
                } as Variables
              }
            >
              <i className="arriere" />
              <i className="avant" />
            </span>
          </span>
        ) : null}
        {!plein && <><span className="sol" /><span className="rayon" /><span className="halo" /></>}
        <canvas />
        <span className="ombres" style={{opacity:plein?0:(reglages?.ombre??100)/100}}>
          {articles.map((a, k) => (
            <span key={a.chemin} className="ombre" style={variablesArticle(a, k)} />
          ))}
        </span>
        <span className="arts" style={reglages?.filtre||reglages?.objets?{zIndex:2}:undefined}>
          {articles.map((a, k) => (
            <span key={a.chemin} className="article" data-testid="objet-bulle" {...controles(a.chemin)} style={{...variablesArticle(a,k),touchAction:edition?"none":undefined,outline:edition?.selection===a.chemin?"2px dashed var(--card)":undefined}}>
              {edition?.selection===a.chemin&&<button type="button" className="objet-supprimer" aria-label="Supprimer l’objet sélectionné" onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();edition.supprimer(a.chemin);}}>×</button>}
              <span className="para">
                <span className="arrive">
                  <span className={a.loin ? "flotte loin" : "flotte"}>
                    <img
                      {...sourcesPhoto(a.chemin,"45vw")}
                      style={imageStyle(a.chemin)}
                      onError={()=>{if(element.current)securiserBulle(element.current);}}
                      alt=""
                      draggable={false}
                      decoding="async"
                      fetchPriority={prioritaire?"high":"auto"}
                      loading={prioritaire?"eager":"lazy"}
                      width={photos.find(p=>p.chemin===a.chemin)?.largeur}
                      height={photos.find(p=>p.chemin===a.chemin)?.hauteur}
                    />
                  </span>
                </span>
              </span>
            </span>
          ))}
        </span>
        {!plein && <span className="bas" />}
        {!!reglages?.filtre&&<span style={{position:"absolute",inset:0,pointerEvents:"none",background:filtreVisuel(reglages),opacity:reglages.filtre/100,zIndex:4}}/>}
        <canvas />
        <span className="lueur" />
        <span className="voile" />
      </span>
      {edition?.selection&&(plein??decor)?.chemin===edition.selection&&<button type="button" className="objet-supprimer" aria-label="Supprimer l’objet sélectionné" onPointerDown={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();edition.supprimer(edition.selection);}}>×</button>}
      <span className="infos-bulle">
      {prix ? <span className="prix" style={reglages?.filtre||reglages?.objets?{zIndex:5}:undefined}>{prix.replace(" ", "\u00a0")}</span> : null}
      {(titre||sousTitre) && <span className="titre">
        <strong>
          {mots.map((mot, rang) => (
            <span key={rang}>
              {rang > 0 ? " " : null}
              <span className={mot.vif ? "mot fluo" : "mot"}>
                {mot.lettres.map(({ lettre, i }) => (
                  <span key={i} className="l" style={{ "--i": i } as Variables}>
                    {lettre}
                  </span>
                ))}
              </span>
            </span>
          ))}
        </strong>
        {sousTitre ? <em>{sousTitre}</em> : null}
      </span>}
      </span>
    </>
  );

  if (!lien) {
    return (
      <div ref={(noeud) => void (element.current = noeud)} className={classe} style={{...style,touchAction:edition?"none":undefined,outline:edition&&edition.selection===(plein??decor)?.chemin?"2px dashed var(--card)":undefined}} {...(plein ? controles(plein.chemin) : decor ? controles(decor.chemin) : {})} data-edition={edition?(animer?"animation":"pause"):undefined} role={edition?"group":"img"} aria-label={nomComplet}>
        {contenu}
      </div>
    );
  }
  return (
    <Link
      ref={(noeud: HTMLAnchorElement | null) => void (element.current = noeud)}
      to="/catalogue"
      activeProps={{}}
      inactiveProps={{}}
      resetScroll={!conserverDefilement}
      onClick={conserverDefilement?()=>window.dispatchEvent(new CustomEvent("catalogue:categorie",{detail:lien.cat??""})):undefined}
      search={lien}
      className={classe}
      style={style}
      aria-label={nomComplet}
      data-testid="bulle"
      draggable={false}
    >
      {contenu}
    </Link>
  );
}

function variablesArticle(a: ReturnType<typeof placerArticles>[number], rang: number): Variables {
  return {
    "--n": rang,
    "--x": `${a.x}%`,
    "--y": `${a.y}%`,
    "--l": `${a.l}cqmin`,
    "--r": `${a.r}deg`,
    "--z": a.z,
    "--prof": a.prof,
    "--d": `${a.d}s`,
    "--dec": `${-rang * 1.7}s`,
    "--sol": `${a.sol}%`,
  };
}
