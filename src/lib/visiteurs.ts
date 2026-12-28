import {z} from 'zod';
export const INTERVALLE_SIGNAL=30_000,INTERVALLE_COMPTE=15_000,SEUIL_EN_LIGNE=75_000;
export const signalVisite=z.object({visite:z.uuid(),page:z.enum(['accueil','catalogue','fiche','panier']),reference:z.string().regex(/^[A-Z]{2,4}-\d{1,6}$/).optional(),panier:z.boolean()}).superRefine((v,c)=>{if(v.page==='fiche'&&!v.reference)c.addIssue({code:'custom',path:['reference'],message:'Référence requise'});});
export type SignalVisite=z.infer<typeof signalVisite>;
export const compteVisites=z.object({total:z.number().int().nonnegative(),paniers:z.number().int().nonnegative(),pages:z.array(z.object({page:z.enum(['accueil','catalogue','fiche','panier']),reference:z.string().nullable(),nom:z.string().nullable(),nombre:z.number().int().nonnegative()}))});
export function robotConnu(ua:string){return /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|headlesschrome/i.test(ua);}
export function pageVisitee(pathname:string,reference:unknown):Pick<SignalVisite,'page'|'reference'>|null{if(pathname==='/')return{page:'accueil'};if(pathname==='/panier')return{page:'panier'};if(pathname==='/catalogue')return typeof reference==='string'&&/^[A-Z]{2,4}-\d{1,6}$/.test(reference)?{page:'fiche',reference}:{page:'catalogue'};return null;}
