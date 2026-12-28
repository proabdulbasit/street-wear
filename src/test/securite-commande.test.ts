// @vitest-environment node
import {beforeEach,expect,it,vi} from 'vitest';
const id='00000000-0000-4000-8000-ffffffffffff';
const etat=vi.hoisted(()=>({rpc:vi.fn(async(..._args:unknown[])=>({data:[{etat:'invalide'}],error:null}))}));
vi.mock('@tanstack/react-start',()=>({createServerFn:()=>{
 let v=(d:unknown)=>d; const c={inputValidator:(f:(d:unknown)=>unknown)=>{v=f;return c;},handler:(h:(o:{data:unknown})=>unknown)=>async(o:{data:unknown})=>h({data:v(o.data)})};return c;
}}));
vi.mock('@tanstack/react-start/server',()=>({getRequestIP:()=> 'test'}));
vi.mock('@/lib/backend.server',()=>({clientServeur:()=>({rpc:etat.rpc,from:(t:string)=>{
 const res={data:t==='reglages'?{numero_whatsapp:'32470000000',boutique_ouverte:true}:t==='apparence'?{retrait_actif:true,livraison_active:true,livraison_min_articles:2}:t==='villes_retrait'?[{id:'00000000-0000-4000-8000-ffffffffffff',nom:'Test'}]:null,error:null};
 const q={select:()=>q,eq:()=>q,maybeSingle:async()=>res,then:(f:(r:unknown)=>unknown)=>Promise.resolve(res).then(f)};return q;
}})}));
vi.mock('@/lib/catalogue.server',()=>({lireCatalogue:async()=>[{id:'00000000-0000-4000-8000-ffffffffffff',nom:'Produit test',reference:'CH-TEST',categorieId:'c',prixCentimes:5000,photo:null}],lireCategories:async()=>[{id:'c',typeTaille:'pointures'}]}));
vi.mock('@/lib/panier.server',()=>({empreinte:async()=> 'test',lirePacksActifs:async()=>[],verifierCodePromo:vi.fn(),lireArticles:async()=>[{id:'00000000-0000-4000-8000-ffffffffffff',categorieId:'c',prixCentimes:5000,stocks:{'40':5}}]}));
import {envoyerCommande} from '@/lib/commande.functions';
const demande={cle:id,lignes:[{id,taille:'40',quantite:2}],prenom:'Test',mode:'livraison',ville:null,codePostal:'1000',precision:'',code:null,langue:'fr',totalCentimes:10000,piege:''};
const envoyer=envoyerCommande as unknown as (d:{data:unknown})=>Promise<unknown>;
beforeEach(()=>etat.rpc.mockClear());
it('un faux prix est ignoré, le serveur copie 5000 centimes par pièce',async()=>{
 await envoyer({data:{...demande,lignes:[{...demande.lignes[0],prixCentimes:1}]}});
 const param=etat.rpc.mock.calls[0]?.[1] as unknown as {p_articles:{prix_centimes:number}[]};
 expect(param.p_articles[0]?.prix_centimes).toBe(5000);
});
it('une fausse remise est ignorée, le serveur calcule 10000 centimes et zéro remise',async()=>{
 await envoyer({data:{...demande,remise_code:9999,remise_pack:9999}});
 const param=etat.rpc.mock.calls[0]?.[1] as unknown as {p_commande:{total:number;remise_code:number;remise_pack:number}};
 expect(param.p_commande).toMatchObject({total:10000,remise_code:0,remise_pack:0});
});
it('un total falsifié est recalculé sans créer de commande',async()=>{
 expect(await envoyer({data:{...demande,totalCentimes:1}})).toEqual({etat:'total',totalCentimes:10000,code:null});
 expect(etat.rpc).not.toHaveBeenCalled();
});
it('une quantité négative est refusée avant la base',async()=>{
 await expect(envoyer({data:{...demande,lignes:[{id,taille:'40',quantite:-1}]}})).rejects.toThrow();
 expect(etat.rpc).not.toHaveBeenCalled();
});
