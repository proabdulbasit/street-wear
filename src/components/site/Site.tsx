import {initialiserLangueSite,choisirLangueSite,enregistrerLangueSite,suivreLangueSite,preferenceLangueSite} from '@/lib/langue-site';
import {useQueryClient} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {createContext,useCallback,useContext,useEffect,useLayoutEffect,useMemo,useState,useSyncExternalStore,type ReactNode} from 'react';
import {interpoler,nomDe,type CategoriePublique,type Langue} from '@/lib/catalogue';
import type {Site} from '@/lib/catalogue.server';
import {chargerSite,chargerTextesSecours} from '@/lib/catalogue.functions';
import {BanderoleSite} from './BanderoleSite';
import {BulleAjout} from './BulleAjout';
type ValeurSite={site:Site;langue:Langue;changerLangue:(langue:Langue)=>void;t:(cle:string,valeurs?:Record<string,string|number>)=>string;nomCategorie:(c:CategoriePublique)=>string};
const Contexte=createContext<{client:ValeurSite;serveur:ValeurSite}|null>(null),abonnerHydratation=()=>()=>{};
const useAvantPeinture=typeof window==='undefined'?useEffect:useLayoutEffect;
export function useSite():ValeurSite{const hydrate=useSyncExternalStore(abonnerHydratation,()=>true,()=>false),v=useContext(Contexte);if(!v)throw new Error('Contexte du site absent');return hydrate?v.client:v.serveur;}
export function SiteClient({site,children,avecEntete=false}:{site:Site;children:ReactNode;avecEntete?:boolean}){
 const [premierSite]=useState(site),[langue,setLangue]=useState<Langue>(site.langue),[erreur,setErreur]=useState(false);
 const client=useQueryClient(),charger=useServerFn(chargerSite),secours=useServerFn(chargerTextesSecours);
 const lireLangue=useCallback(async(nouvelle:Langue)=>{setErreur(false);let donnees:Site;try{donnees=await client.fetchQuery({queryKey:['site','langue',nouvelle],queryFn:()=>charger({data:{langue:nouvelle}}),staleTime:0});}catch{const textes=await secours({data:{langue:nouvelle}});donnees={...site,langue:nouvelle,textes:{fr:nouvelle==='fr'?textes:{},nl:nouvelle==='nl'?textes:{},en:nouvelle==='en'?textes:{}}};setErreur(true);}if(preferenceLangueSite()!==nouvelle)return;client.setQueryData(['site'],donnees);choisirLangueSite(nouvelle);},[client,charger,secours,site]);
 useAvantPeinture(()=>{const retenue=initialiserLangueSite();const retirer=suivreLangueSite(setLangue);if(retenue!==site.langue){document.documentElement.dataset['langueAttente']='oui';void lireLangue(retenue).catch(()=>setErreur(true));}else setLangue(retenue);return retirer;},[site.langue]);
 useAvantPeinture(()=>{document.documentElement.lang=langue;let frame=0;if(preferenceLangueSite()===langue&&site.langue===langue)frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{delete document.documentElement.dataset['langueAttente'];document.dispatchEvent(new Event('site:visible'));});});return()=>cancelAnimationFrame(frame);},[langue,site.langue]);
 const changerLangue=useCallback((nouvelle:Langue)=>{enregistrerLangueSite(nouvelle);void lireLangue(nouvelle).catch(()=>setErreur(true));},[lireLangue]);
 const creerValeur=(choisie:Langue,d:Site):ValeurSite=>({site:d,langue:choisie,changerLangue,t:(cle,valeurs)=>interpoler(d.textes[choisie][cle]?.trim()||d.textes.fr[cle]?.trim()||cle,valeurs),nomCategorie:c=>nomDe(c,choisie)});
 const valeur=useMemo(()=>({client:creerValeur(langue,site),serveur:creerValeur(premierSite.langue,premierSite)}),[site,langue,premierSite,changerLangue]);
 const {noir,fond,accent}=site.couleurs;return <Contexte.Provider value={valeur}><style>{`:root{--noir:${noir};--fond:${fond};--couleur-accent:${accent}}`}</style>{!avecEntete&&<div className="haut-site"><BanderoleSite/></div>}{erreur&&<p role="status" className="sr-only">{valeur.client.t('general.langue_erreur')}</p>}{children}<BulleAjout langue={langue}/></Contexte.Provider>;
}
