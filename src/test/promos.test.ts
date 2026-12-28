import { recalculerCommande } from "@/lib/commandes-admin";
import { describe, expect, it } from "vitest";
import { calculePromos, type Pack, type Unite } from "@/lib/promos";
import { calculerPanier, type PackActif } from "@/lib/panier";
const packs:Pack[]=[{id:'mix',nom:'PACK FOLIE',prix:12000,lignes:[{categorieId:'ch',quantite:1},{categorieId:'sa',quantite:1},{categorieId:'ve',quantite:1}]},{id:'quatre',nom:'4 PAIRES',prix:20000,lignes:[{categorieId:'ch',quantite:4}]}];
const actives:PackActif[]=packs.map(p=>({id:p.id,nom:p.nom,prixCentimes:p.prix,accroche:'',afficher:true,economie:null,lignes:p.lignes.map(l=>({...l,produits:[],enStock:true}))}));
function unites(ch:number,sa:number,ve:number,prix=6000):Unite[]{return [['ch',ch,prix],['sa',sa,4000],['ve',ve,6000]].flatMap(([id,n,p])=>Array.from({length:Number(n)},(_,k)=>({id:`${id}-${k}`,categorieId:String(id),prix:Number(p),photo:'/images/exemple.webp'})));}
describe('meilleure remise exclusive, exemples du propriétaire',()=>{
 for(const [ch,sa,ve,remise,total] of [[1,0,0,0,6000],[1,1,1,4000,12000],[4,0,0,4000,20000],[4,1,1,4000,30000],[5,1,1,8000,32000],[8,0,0,8000,40000]])it(`${ch} paires, ${sa} sac, ${ve} vêtement`,()=>{
  const pieces=unites(ch!,sa!,ve!);const r=calculePromos(pieces,packs,[]);expect(r.remise).toBe(remise);expect(pieces.reduce((s,p)=>s+p.prix,0)-r.remise).toBe(total);
  const calcul=calculerPanier(pieces.map(p=>({id:p.id,taille:'41',quantite:1})),pieces.map(p=>({id:p.id,categorieId:p.categorieId,prixCentimes:p.prix,stocks:{'41':1}})),actives);expect(calcul.totalCentimes).toBe(total);expect(calcul.remisePackCentimes).toBe(remise);
  expect(recalculerCommande(pieces.map(p=>({produitId:p.id,categorieId:p.categorieId,prixCentimes:p.prix,quantite:1})),actives,null).totalCentimes).toBe(total);
  const utilisees=r.promos.flatMap(p=>p.fois?p.cases.flatMap(c=>c.unite?[c.unite.id]:[]):[]);expect(new Set(utilisees).size).toBe(utilisees.length);
 });
 it('quatre paires à 50 € : barre cachée',()=>{const r=calculePromos(unites(4,0,0,5000),packs,[]);expect(r.remise).toBe(0);expect(r.promos.find(p=>p.pack.id==='quatre')?.visible).toBe(false);});
 it('pas de paire : barre quatre paires cachée',()=>{expect(calculePromos(unites(0,1,0),packs,[{id:'ch',categorieId:'ch',prix:6000,photo:'/images/exemple.webp',quantite:4}]).promos.find(p=>p.pack.id==='quatre')?.visible).toBe(false);});
 it('code appliqué après les deux remises, non cumulable inchangé',()=>{const u=unites(5,1,1),d=u.map(p=>({id:p.id,taille:'41',quantite:1})),a=u.map(p=>({id:p.id,categorieId:p.categorieId,prixCentimes:p.prix,stocks:{'41':1}}));expect(calculerPanier(d,a,actives,{code:'TEST',type:'pourcent',valeur:10,cumulPack:true}).totalCentimes).toBe(28800);expect(calculerPanier(d,a,actives,{code:'TEST',type:'pourcent',valeur:10,cumulPack:false}).totalCentimes).toBe(32000);});
});
