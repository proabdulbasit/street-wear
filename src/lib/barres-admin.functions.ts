import {createServerFn} from '@tanstack/react-start';
import {jetonAdmin} from './admin-jeton';
import {sauvegardeBarres,validerBullesPack} from './barres-panier';
import {adminDeLaRequete} from './commandes-admin.server';
import {enregistrerBarres,enregistrerReglagesBarres} from './barres-admin.server';
export const enregistrerBarresPanier=createServerFn({method:'POST'}).middleware([jetonAdmin]).inputValidator(d=>sauvegardeBarres.parse(d)).handler(async({data})=>{
  const admin=await adminDeLaRequete();if(!admin)throw new Error('Reconnecte-toi avec ton compte administrateur.');
  return enregistrerBarres(admin,data);
});

export const enregistrerBullesPack=createServerFn({method:'POST'}).middleware([jetonAdmin]).inputValidator(validerBullesPack).handler(async({data})=>{
 const admin=await adminDeLaRequete();if(!admin)throw new Error('Reconnecte-toi avec ton compte administrateur.');
 return enregistrerReglagesBarres(admin,data);
});
