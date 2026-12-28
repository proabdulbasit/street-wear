import { clientServeur } from './backend.server';
import type { z } from 'zod';
import type { sauvegardeBarres } from './barres-panier';
export async function enregistrerBarres(admin:string,d:z.infer<typeof sauvegardeBarres>){
  const client=clientServeur();
  const {data:avant,error:lecture}=await client.from('packs').select('id,prix_centimes').in('id',d.barres.map(b=>b.id));
  if(lecture)throw new Error('Lecture des packs impossible.');
  if(!d.prixConfirme&&d.barres.some(b=>avant?.find(p=>p.id===b.id)?.prix_centimes!==b.prix_centimes))throw new Error('Confirme le nouveau prix avant d’enregistrer.');
  const {data,error}=await client.rpc('barres_enregistrer',{p_admin:admin,p_barres:d.barres.map(b=>({...b,prix_confirme:d.prixConfirme}))});
  if(error||data!=='ok')throw new Error(data==='interdit'?'Reconnecte-toi avec ton compte administrateur.':'Les barres n’ont pas pu être enregistrées. Tes changements sont conservés.');
  return {etat:'ok' as const};
}

export async function enregistrerReglagesBarres(admin:string,d:{barres:{id:string;reglages:import('./barres-panier').ReglagesBarre}[]}){
 const {data,error}=await clientServeur().rpc('barres_reglages_enregistrer',{p_admin:admin,p_barres:d.barres});
 if(error)throw new Error(`Enregistrement impossible (code ${error.code||'inconnu'}). Tes changements sont conservés.`);
 if(data!=='ok'){
  const messages:Record<string,string>={interdit:'Reconnecte-toi avec ton compte administrateur.',reglages_invalides:'Vérifie les couleurs, les nombres et les champs des bulles du pack.',repere_manquant:'Ajoute {articles} dans la phrase d’ajout et {montant} dans la phrase de gain, ou laisse la phrase vide.',pack_absent:'Un pack a été supprimé. Rouvre l’éditeur avant de réessayer.',pack_double:'Le même pack est envoyé deux fois. Rouvre l’éditeur.',invalide:'Vérifie les champs des bulles du pack.'};
  throw new Error(messages[data??'']??`Enregistrement impossible (code ${data||'inconnu'}). Tes changements sont conservés.`);
 }
 return {etat:'ok' as const};
}
