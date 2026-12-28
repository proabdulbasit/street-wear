import {useMutation} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {useRouterState} from '@tanstack/react-router';
import {useEffect,useRef} from 'react';
import {signalerVisite} from '@/lib/visiteurs.functions';
import {INTERVALLE_SIGNAL,pageVisitee,type SignalVisite as Signal} from '@/lib/visiteurs';
import {usePanier} from './panier-appareil';
/** Aucun affichage et aucun blocage de page, même si le signal échoue. */
export function SignalVisite(){const location=useRouterState({select:s=>({pathname:s.location.pathname,reference:(s.location.search as Record<string,unknown>)['p']})}),panier=usePanier().length>0;const appeler=useServerFn(signalerVisite),{mutateAsync}=useMutation({mutationFn:(data:Signal)=>appeler({data}),retry:false});const chaine=useRef<Promise<unknown>>(Promise.resolve());
 useEffect(()=>{const page=pageVisitee(location.pathname,location.reference);if(!page)return;let arrete=false,identifiant:string|null=null;try{identifiant=sessionStorage.getItem('visite-site');if(!identifiant){identifiant=crypto.randomUUID();sessionStorage.setItem('visite-site',identifiant);}}catch{return;}
 const envoyer=()=>{if(arrete||(document.visibilityState!=='visible'||document.documentElement.dataset['langueAttente']==='oui'))return;chaine.current=chaine.current.catch(()=>{}).then(()=>{if(arrete||(document.visibilityState!=='visible'||document.documentElement.dataset['langueAttente']==='oui'))return;return mutateAsync({visite:identifiant!,...page,panier}).catch(()=>{});});};let frame=0;frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(envoyer);});const intervalle=window.setInterval(envoyer,INTERVALLE_SIGNAL),reveil=()=>{if(document.visibilityState==='visible')envoyer();};document.addEventListener('visibilitychange',reveil);document.addEventListener('site:visible',envoyer);return()=>{arrete=true;cancelAnimationFrame(frame);window.clearInterval(intervalle);document.removeEventListener('visibilitychange',reveil);document.removeEventListener('site:visible',envoyer);};},[location.pathname,location.reference,panier,mutateAsync]);return null;}
