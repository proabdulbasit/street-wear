import type {Langue} from './catalogue';
export function phrasesWhatsapp(d:Record<string,unknown>,langue:Langue){const choisir=(k:string)=>String((langue==='fr'?d[k]:d[`${k}_${langue}`])||d[k]||'');return{debut:choisir('message_debut_whatsapp'),fin:choisir('message_fin_whatsapp')};}
