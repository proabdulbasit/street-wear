import {LANGUE_DEPART, type Langue} from './catalogue';
export const CLE_LANGUE_SITE='langue-site';
let choix:Langue|null=null;
const ecouteurs=new Set<(langue:Langue)=>void>();
export const langueChoisie=(v:unknown):Langue|null=>v==='fr'||v==='nl'||v==='en'?v:null;
/** Appelée seulement après montage : la préférence explicite reste prioritaire sur les données d’une page. */
export function initialiserLangueSite(){if(choix){document.cookie=`langue=${choix}; path=/; max-age=31536000; samesite=lax`;return choix;}let retenue:Langue|null=null;try{retenue=langueChoisie(localStorage.getItem(CLE_LANGUE_SITE));}catch{}if(!retenue){const cookie=/(?:^|;\s*)langue=(fr|nl|en)(?:;|$)/.exec(document.cookie);retenue=langueChoisie(cookie?.[1]);}choix=retenue??LANGUE_DEPART;if(retenue)try{localStorage.setItem(CLE_LANGUE_SITE,retenue);}catch{}document.cookie=`langue=${choix}; path=/; max-age=31536000; samesite=lax`;return choix;}
export function enregistrerLangueSite(langue:Langue){choix=langue;try{localStorage.setItem(CLE_LANGUE_SITE,langue);}catch{}document.cookie=`langue=${langue}; path=/; max-age=31536000; samesite=lax`;}
export function choisirLangueSite(langue:Langue){enregistrerLangueSite(langue);for(const ecouter of ecouteurs)ecouter(langue);}
export function suivreLangueSite(ecouter:(langue:Langue)=>void){ecouteurs.add(ecouter);return()=>{ecouteurs.delete(ecouter);};}
export function preferenceLangueSite(){return choix;}
