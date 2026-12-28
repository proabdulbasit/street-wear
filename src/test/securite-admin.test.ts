// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
const etat=vi.hoisted(()=>({jeton:'',idAdmin:vi.fn(async()=>null),client:vi.fn(()=>{throw Error('Accès privilégié inattendu');})}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{
 let valider=(d:unknown)=>d;
 const chaine={middleware:()=>chaine,inputValidator:(v:(d:unknown)=>unknown)=>{valider=v;return chaine;},handler:(h:(c:{data:unknown})=>unknown)=>async(o?:{data?:unknown})=>h({data:valider(o?.data)})};return chaine;
}}));
vi.mock('@tanstack/react-start/server',()=>({getRequestHeader:()=>etat.jeton}));
vi.mock('@/lib/admin-jeton',()=>({jetonAdmin:{}}));
vi.mock('@/lib/backend.server',()=>({idAdmin:etat.idAdmin,estAdmin:async()=>false,clientServeur:etat.client}));
import * as commandes from '@/lib/commandes-admin.functions';
import * as produits from '@/lib/produits-admin.functions';
import {enregistrerToutAccueil} from '@/lib/accueil-admin.functions';
import {enregistrerBarresPanier,enregistrerBullesPack} from '@/lib/barres-admin.functions';
import {lireVisites} from '@/lib/visiteurs-admin.functions';
import {verifierAdmin} from '@/lib/admin.functions';
const id='00000000-0000-4000-8000-ffffffffffff';
const essais:[string,unknown,unknown][]=[
 ['changerStatutCommande',commandes.changerStatutCommande,{id,action:'valider'}],
 ['modifierLaCommande',commandes.modifierLaCommande,{id,version:1,lignes:[{ligneId:null,produitId:id,taille:'40',quantite:1}],totalCentimes:1}],
 ['supprimerLesCommandes',commandes.supprimerLesCommandes,{ids:[id]}],
 ['enregistrerLeStock',produits.enregistrerLeStock,{produitId:id,lignes:[{taille:'40',attendu:0,nouveau:1}]}],
 ['enregistrerLaFiche',produits.enregistrerLaFiche,{id:null,nom:'Test',marqueId:id,categorieId:id,modele:'Test',prixCentimes:1,conseil:'',visible:false,photos:[],stocks:[],retirerTailles:false,tailles:['40']}],
 ['appliquerAuLot',produits.appliquerAuLot,{action:'cacher',ids:[id]}],
 ['supprimerLeProduit',produits.supprimerLeProduit,{id}],
 ['modifierLaTaille',produits.modifierLaTaille,{produitId:id,action:'ajouter',taille:'40',attendu:0}],
 ['completerLesIdentites',produits.completerLesIdentites,{lignes:[{id,marqueId:id,modele:'Test'}]}],
 ['enregistrerToutAccueil',enregistrerToutAccueil,{bulles:[],packs:[],supprimees:[]}],
 ['enregistrerBarresPanier',enregistrerBarresPanier,{barres:[],prixConfirme:false}],
 ['enregistrerBullesPack',enregistrerBullesPack,{barres:[{id,reglages:{}}]}],
 ['lireVisites',lireVisites,undefined],
 ['verifierAdmin',verifierAdmin,undefined],
];
beforeEach(()=>{etat.idAdmin.mockClear();etat.client.mockClear();});
describe.each(['visiteur','non-admin simulé'])('%s : chaque fonction admin refuse avant tout accès privilégié',identite=>{
 it.each(essais)('%s',async(_nom,fonction,data)=>{
  etat.jeton=identite==='visiteur'?'':'Bearer compte-valide-sans-role-admin';
  const appeler=fonction as (o:{data:unknown})=>Promise<unknown>;
  try {const r=await appeler({data});expect(r).toMatchObject(_nom==='verifierAdmin'?{admin:false}:{etat:'interdit'});}
  catch(e){expect(String(e)).toMatch(/Interdit|Indisponible|administrateur/);}
  expect(etat.client).not.toHaveBeenCalled();
 });
});
