import {useRouter} from '@tanstack/react-router';
import {useServerFn} from '@tanstack/react-start';
import {useEffect,useLayoutEffect,useState} from 'react';
import {chargerTextesSecours} from '@/lib/catalogue.functions';
import {initialiserLangueSite} from '@/lib/langue-site';
import type {Site} from '@/lib/catalogue.server';
/** Traduction même si la lecture du site a échoué : une seule langue, sans données privées. */
export function TexteSecours({cle}:{cle:string}){const router=useRouter(),qc=router.options.context.queryClient,charger=useServerFn(chargerTextesSecours);const [texte,setTexte]=useState(()=>{const site=qc.getQueryData<Site>(['site']);return site?.textes[site.langue][cle]??'';});const [pret,setPret]=useState(false);useEffect(()=>{let actif=true;const langue=initialiserLangueSite();const site=qc.getQueryData<Site>(['site']);if(site?.textes[langue][cle]){setTexte(site.textes[langue][cle]);setPret(true);}else void qc.fetchQuery({queryKey:['textes','secours',langue],queryFn:()=>charger({data:{langue}}),staleTime:Infinity}).then(t=>{if(actif){setTexte(t[cle]??'');setPret(true);}});return()=>{actif=false;};},[qc,charger,cle]);useLayoutEffect(()=>{if(pret){document.documentElement.lang=initialiserLangueSite();delete document.documentElement.dataset['langueAttente'];}},[pret]);return <>{texte}</>;}
