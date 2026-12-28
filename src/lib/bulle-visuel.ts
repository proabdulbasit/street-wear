import type { VisuelsBulle } from "./accueil-editeur";
export function filtreVisuel(v:VisuelsBulle):string {return `radial-gradient(ellipse ${v.cercleTaille??60}% ${v.cercleTaille??60}% at 50% ${v.cercleHauteur??50}%, transparent 28%, rgba(0,0,0,.6) 62%, #000 92%)`;}
