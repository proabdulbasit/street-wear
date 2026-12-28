import { z } from 'zod';
import { CHEMIN_PHOTO_VALIDE, adressePhoto } from './photos';
import type { Promo } from './promos';

const couleur = z.string().regex(/^#[0-9a-f]{6}$/i).optional();
const texteCourt=(max:number)=>z.string().refine(v=>Array.from(v).length<=max,'Texte trop long.');
const phrases = z.object({fr:texteCourt(120).optional(),nl:texteCourt(120).optional(),en:texteCourt(120).optional()}).optional();
export const reglagesBarre = z.object({
  fond:couleur,texte:couleur,accent:couleur,vide:couleur,
  tailleNom:z.number().min(11).max(17).optional(),taillePhrase:z.number().min(10).max(15).optional(),
  tailleRonds:z.number().min(26).max(40).optional(),arrondi:z.number().min(0).max(30).optional(),hauteur:z.number().min(52).max(84).optional(),
  visible:z.boolean().optional(),ordre:z.number().int().min(0).max(999999).optional(),disposition:z.enum(['droite','gauche','dessous']).optional(),nom:z.object({fr:texteCourt(40).optional(),nl:texteCourt(40).optional(),en:texteCourt(40).optional()}).optional(),meilleur:phrases,
  photo:z.string().regex(CHEMIN_PHOTO_VALIDE).optional(),ajouter:phrases,gagne:phrases,
});
export type ReglagesBarre=z.infer<typeof reglagesBarre>;
export function lireReglagesBarre(v:unknown):ReglagesBarre{const r=reglagesBarre.safeParse(v);return r.success?r.data:{};}
export const barreEditeur=z.object({id:z.uuid(),nom:z.string().trim().min(1).max(30),prix_centimes:z.number().int().min(0).max(99999999),afficher_panier:z.boolean(),ordre:z.number().int().min(0).max(999999),reglages:reglagesBarre});
export type BarreEditeur=z.infer<typeof barreEditeur>;
export const sauvegardeBarres=z.object({barres:z.array(barreEditeur).max(100),prixConfirme:z.boolean()});
/** La photo d'une pièce ajoutée ne peut jamais être remplacée par le décor. */
export function photoRond(c:Promo['cases'][number],r:ReglagesBarre){return c.unite?c.unite.photo:r.photo?adressePhoto(r.photo,600):c.photo;}
/** Les valeurs automatiques restent obligatoires, même si le modèle de phrase les omet. */
export function phraseBarre(r:ReglagesBarre,k:'ajouter'|'gagne',langue:'fr'|'nl'|'en',valeur:string,secours:string){
  const modele=r[k]?.[langue]?.trim()||r[k]?.fr?.trim();if(!modele)return secours;
  const jetons=k==='ajouter'?['{articles}']:['{montant}','{prix}'];
  return jetons.some(j=>modele.includes(j))?jetons.reduce((s,j)=>s.split(j).join(valeur),modele):modele+' '+valeur;
}
export function copierDesign(source:ReglagesBarre,cible:ReglagesBarre):ReglagesBarre{
  const {ajouter:_a,gagne:_g,meilleur:_m,nom:_n,visible:_v,ordre:_o,...design}=source;
  const {ajouter,gagne,meilleur,nom,visible,ordre}=cible;
  return {...design,...(ajouter?{ajouter}:{}),...(gagne?{gagne}:{}),...(meilleur?{meilleur}:{}),...(nom?{nom}:{}),...(visible!==undefined?{visible}:{}),...(ordre!==undefined?{ordre}:{})};
}

export function nomBulle(r:ReglagesBarre|undefined,langue:'fr'|'nl'|'en',nomPromo:string){return r?.nom?.[langue]?.trim()||r?.nom?.fr?.trim()||nomPromo;}
export function texteBarre(r:ReglagesBarre,k:'nom'|'meilleur',langue:'fr'|'nl'|'en',secours:string){return k==='nom'?nomBulle(r,langue,secours):r[k]?.[langue]?.trim()||r[k]?.fr?.trim()||secours;}
export function jetonsBarreValides(r:ReglagesBarre){return Object.values(r.ajouter??{}).every(v=>!v?.trim()||v.includes('{articles}'))&&Object.values(r.gagne??{}).every(v=>!v?.trim()||v.includes('{montant}')||v.includes('{prix}'));}
export const sauvegardeReglagesBarres=z.object({barres:z.array(z.object({id:z.uuid(),reglages:reglagesBarre.refine(jetonsBarreValides,'Ajoute le repère automatique dans la phrase.')})).min(1).max(100)});
export function validerBullesPack(d:unknown){
 const resultat=sauvegardeReglagesBarres.safeParse(d);
 if(resultat.success)return resultat.data;
 const issue=resultat.error.issues[0];
 throw new Error(issue?.message==='Texte trop long.'?(issue.path.includes('nom')?'Nom : 40 caractères maximum dans chaque langue.':'Phrase : 120 caractères maximum dans chaque langue.'):issue?.code==='custom'?'Ajoute {articles} dans la phrase d’ajout et {montant} dans la phrase de gain, ou laisse la phrase vide.':'Vérifie les couleurs, les nombres et les champs des bulles du pack.');
}
export function contrasteBarre(fond:string,texte:string){const lum=(h:string)=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return (c[0]??0)*0.2126+(c[1]??0)*0.7152+(c[2]??0)*0.0722;};const a=lum(fond),b=lum(texte);return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);}
