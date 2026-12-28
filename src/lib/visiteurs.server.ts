import {getRequestHeader} from '@tanstack/react-start/server';
import {clientServeur,idAdmin} from './backend.server';
import {compteVisites,robotConnu,type SignalVisite} from './visiteurs';
export async function enregistrerSignal(d:SignalVisite){if(robotConnu(getRequestHeader('user-agent')??''))return{accepte:false};const h=getRequestHeader('authorization')??'',jeton=h.startsWith('Bearer ')?h.slice(7):'';if(jeton&&await idAdmin(jeton))return{accepte:false};const {data,error}=await clientServeur().rpc('visite_signaler',{p_visite:d.visite,p_page:d.page,p_reference:d.reference??'',p_panier:d.panier});return{accepte:!error&&data===true};}
export async function compterVisites(){const h=getRequestHeader('authorization')??'',admin=h.startsWith('Bearer ')?await idAdmin(h.slice(7)):null;if(!admin)throw new Error('Indisponible');const {data,error}=await clientServeur().rpc('visiteurs_compter',{p_admin:admin});if(error)throw new Error('Indisponible');return compteVisites.parse(data);}
