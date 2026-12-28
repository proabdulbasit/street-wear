import {describe,it,expect} from 'vitest';
import {actionsReglages,contraste,type DonneesReglages} from '@/lib/reglages';
import {phrasesWhatsapp} from '@/lib/phrases-whatsapp';
import {reglageEssai} from './reglages-fixture';

const copier=(a:DonneesReglages)=>JSON.parse(JSON.stringify(a)) as DonneesReglages;
describe('réglages',()=>{
 it('ne réécrit aucune valeur inchangée',()=>{const a=reglageEssai();expect(actionsReglages(a,copier(a))).toEqual([]);});
 it('envoie seulement le champ modifié et sa valeur attendue',()=>{const a=reglageEssai(),b=copier(a);b.apparence['nom_site']='Nouveau';expect(actionsReglages(a,b)).toEqual([{table:'apparence',id:'true',action:'modifier',modifs:{nom_site:'Nouveau'},attendu:{nom_site:'Boutique test'}}]);});
 it('refuse de couper retrait et livraison ensemble',()=>{const a=reglageEssai(),b=copier(a);b.apparence['retrait_actif']=false;b.apparence['livraison_active']=false;expect(()=>actionsReglages(a,b)).toThrow('Garde le retrait');});
 it('normalise le numéro international avant enregistrement',()=>{const a=reglageEssai(),b=copier(a);b.reglages['numero_whatsapp']='+32 400 000 000';expect(actionsReglages(a,b)).toEqual([]);});
 it('refuse une couleur invalide',()=>{const a=reglageEssai(),b=copier(a);b.apparence['couleur_accent']='bleu';expect(()=>actionsReglages(a,b)).toThrow();});
 it('refuse un pourcentage supérieur à 100',()=>{const a=reglageEssai(),b=copier(a);b.codes_promo.push({id:'x',code:'TEST',type:'pourcent',valeur:101,actif:true,cumul_pack:false,fin:null,max_utilisations:null});expect(()=>actionsReglages(a,b)).toThrow('100');});
 it('mesure le contraste noir-blanc à 21',()=>expect(contraste('#000000','#ffffff')).toBeCloseTo(21));
 it('utilise les phrases de la langue ou le français quand vide',()=>{const a={message_debut_whatsapp:'Bonjour',message_debut_whatsapp_nl:'Hallo',message_fin_whatsapp:'Merci',message_fin_whatsapp_nl:''};expect(phrasesWhatsapp(a,'nl')).toEqual({debut:'Hallo',fin:'Merci'});expect(phrasesWhatsapp(a,'en')).toEqual({debut:'Bonjour',fin:'Merci'});});
});
