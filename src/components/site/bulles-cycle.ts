import { phaseBulle } from "@/lib/bulles-cycle";
type Cycle={e:HTMLElement;promo:boolean;horloge:Animation|null;animations:Animation[];tour:number;date:number;delai:number;pause:boolean};
const cycles=new Map<HTMLElement,Cycle>();let minuteur=0;
function arreter(c:Cycle){c.horloge?.cancel();c.horloge=null;c.e.dataset['textePhase']='pause';for(const a of c.animations)a.pause();}
function commencer(c:Cycle){
 const infos=c.e.querySelector<HTMLElement>('.infos-bulle');if(!infos||typeof infos.animate!=="function"||!document.timeline)return;
 const durée=c.promo?7000:9000;const delai=c.promo?(parseFloat(getComputedStyle(c.e).getPropertyValue('--depart'))||1.4)*1000:(parseFloat(getComputedStyle(c.e).getPropertyValue('--tour'))||4.5)*1000;
 c.delai=delai;c.date=Number(document.timeline.currentTime??performance.now());c.tour=0;
 const caché=c.promo?6500/7000:630/9000;const fin=c.promo?1:1260/9000;
 c.horloge=infos.animate([{opacity:1,offset:0},{opacity:1,offset:caché},{opacity:0,offset:caché},{opacity:0,offset:fin},{opacity:1,offset:fin},{opacity:1,offset:1}],{duration:durée,delay:delai,iterations:Infinity,fill:'both'});
 c.horloge.startTime=c.date;
 c.animations=Array.from(infos.querySelectorAll<HTMLElement>('.l,.prix,em')).flatMap(e=>e.getAnimations()).filter(a=>typeof CSSAnimation!=="undefined"&&a instanceof CSSAnimation);
 for(const a of c.animations){a.play();a.startTime=c.date;}
 c.e.dataset['textePhase']='arrivee';
}
function vérifier(){
 let actifs=0;for(const c of cycles.values()){
  const actif=!document.hidden&&!c.pause&&c.e.isConnected&&c.e.classList.contains('actif')&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(!actif){if(c.horloge)arreter(c);if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)c.e.dataset['textePhase']='affiche';continue;}
  if(c.promo&&!c.e.classList.contains('boucle'))continue;
  actifs++;if(!c.horloge)commencer(c);if(!c.horloge)continue;
  const temps=Number(c.horloge.currentTime??0)-c.delai;const tour=Math.max(0,Math.floor(temps/(c.promo?7000:9000)));
  if(tour!==c.tour){c.tour=tour;for(const a of c.animations){if(typeof CSSAnimation!=="undefined"&&a instanceof CSSAnimation&&['bulle-boucle','bulle-releve'].includes(a.animationName)){a.play();a.startTime=c.date+tour*(c.promo?7000:9000);}}}
  const phase=phaseBulle(temps,c.promo);if(c.e.dataset['textePhase']!==phase){c.e.dataset['textePhase']=phase;c.e.dispatchEvent(new CustomEvent("bulle:phase",{detail:phase,bubbles:true}));}
 }
 if(!actifs&&minuteur){window.clearInterval(minuteur);minuteur=0;}
}
export function réveillerCycles(){vérifier();if(!minuteur&&[...cycles.values()].some(c=>c.horloge))minuteur=window.setInterval(vérifier,50);}
export function arrêterCycles(elements:HTMLElement[]){for(const e of elements){const c=cycles.get(e);if(c){c.pause=true;arreter(c);}}réveillerCycles();}
export function reprendreCycles(elements:HTMLElement[]){for(const e of elements){const c=cycles.get(e);if(c)c.pause=false;}réveillerCycles();}
export function inscrireCycle(e:HTMLElement,promo:boolean){const c:Cycle={e,promo,horloge:null,animations:[],tour:0,date:0,delai:0,pause:false};cycles.set(e,c);réveillerCycles();return()=>{arreter(c);cycles.delete(e);réveillerCycles();};}
