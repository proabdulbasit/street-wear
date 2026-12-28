import {useEffect,useSyncExternalStore,type ReactNode,type Dispatch,type SetStateAction} from 'react';
import {texteAdmin} from './admin-textes';
export const CLE_LANGUE_PANEL='langue-panel';
let nl=false;const ecoutes=new Set<()=>void>();
function suivre(f:()=>void){ecoutes.add(f);return()=>{ecoutes.delete(f);};}
const setNl:Dispatch<SetStateAction<boolean>>=valeur=>{const suivant=typeof valeur==='function'?valeur(nl):valeur;nl=suivant;try{localStorage.setItem(CLE_LANGUE_PANEL,nl?'nl':'fr');}catch{}for(const f of ecoutes)f();};
export function a(texte:string):string{return texteAdmin(texte,nl);}
export function localePanel(): 'fr-BE'|'nl-BE' {return nl?'nl-BE':'fr-BE';}
export function nomCategorie(c:{id:string;nom_fr:string;nom_nl?:string|null}|null|undefined,langue:'fr'|'nl'=nl?'nl':'fr'):string {return c?(langue==='nl'?c.nom_nl?.trim():c.nom_fr.trim())||c.nom_fr:'';}
export function prixPanel(centimes:number):string {return new Intl.NumberFormat(localePanel(),{style:'currency',currency:'EUR',minimumFractionDigits:centimes%100===0?0:2,maximumFractionDigits:2}).format(centimes/100);}
export function anciennetePanel(creeLe:string,maintenant:number):string {const date=new Date(creeLe),secondes=Math.max(0,Math.floor((maintenant-date.getTime())/1000));if(Number.isNaN(secondes))return '';if(secondes<60)return a("à l'instant");const format=new Intl.RelativeTimeFormat(localePanel(),{numeric:'always'});if(secondes<3600)return format.format(-Math.floor(secondes/60),'minute');if(secondes<86400)return format.format(-Math.floor(secondes/3600),'hour');if(secondes<7*86400)return format.format(-Math.floor(secondes/86400),'day');return date.toLocaleDateString(localePanel(),{day:'numeric',month:'short'});}
export function LanguePanel({children}:{children:ReactNode}){useEffect(()=>{try{const langue=localStorage.getItem(CLE_LANGUE_PANEL);if(langue==='nl'||langue==='fr')setNl(langue==='nl');}catch{}},[]);return children;}
export function useLanguePanel(){const valeur=useSyncExternalStore(suivre,()=>nl,()=>false);return {nl:valeur,setNl};}
export function LanguesPanel(){const {nl,setNl}=useLanguePanel();return <div role="group" aria-label={a('Langue')} className="flex items-center gap-1">{(['fr','nl'] as const).map(l=><button key={l} type="button" aria-pressed={nl===(l==='nl')} onClick={()=>setNl(l==='nl')} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-border px-2 text-sm font-semibold">{l.toUpperCase()}</button>)}</div>;}
