import {texteDeSecours} from "@/lib/textes-secours";
import {interpoler} from "@/lib/catalogue";
const tFr=(k:string,v?:Record<string,string|number>)=>interpoler(texteDeSecours(k,"fr"),v);
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { BarresPromo } from "@/components/site/BarresPromo";
import { calculePromos, type Pack, type Unite } from "@/lib/promos";
afterEach(cleanup);
const packs:Pack[]=[{id:'mix',nom:'PACK FOLIE',prix:12000,lignes:[{categorieId:'ch',quantite:1},{categorieId:'sa',quantite:1},{categorieId:'ve',quantite:1}]},{id:'quatre',nom:'4 PAIRES',prix:20000,lignes:[{categorieId:'ch',quantite:4}]}];
const mots={ch:{un:'une paire',plusieurs:'paires'},sa:{un:'un sac',plusieurs:'sacs'},ve:{un:'un vêtement',plusieurs:'vêtements'}};
const stock=[{id:'ch',categorieId:'ch',prix:6000,photo:'/images/exemple.webp',quantite:10},{id:'sa',categorieId:'sa',prix:4000,photo:'/images/exemple.webp',quantite:10},{id:'ve',categorieId:'ve',prix:6000,photo:'/images/exemple.webp',quantite:10}];
const piece=(id:string):Unite=>({id,categorieId:id,prix:id==='sa'?4000:6000,photo:'/images/exemple.webp'});
it('une paire : deux barres, un rond coché chacune',()=>{const r=calculePromos([piece('ch')],packs,stock);render(<BarresPromo t={tFr} prixMeilleur="Ton prix est déjà meilleur" promos={r.promos} mots={mots} onChoisir={()=>{}}/>);expect(screen.getByRole('button',{name:/^PACK FOLIE/})).toBeVisible();expect(screen.getByRole('button',{name:/^4 PAIRES/})).toBeVisible();expect(screen.getAllByRole('button',{name:'une paire : ajouté'})).toHaveLength(2);expect(r.promos.every(p=>p.cases.filter(c=>c.unite).length===1)).toBe(true);});
it('panier mixte : PACK FOLIE gagne 40 euros',()=>{const r=calculePromos(['ch','sa','ve'].map(piece),packs,stock);render(<BarresPromo t={tFr} prixMeilleur="Ton prix est déjà meilleur" promos={r.promos} mots={mots} onChoisir={()=>{}}/>);expect(screen.getByRole('button',{name:/PACK FOLIE.*Tu gagnes 40/})).toBeDisabled();expect(r.remise).toBe(4000);});
it('cinq paires, sac et vêtement : les deux promos gagnées, total 320 euros',()=>{const u=[...Array.from({length:5},()=>piece('ch')),piece('sa'),piece('ve')],r=calculePromos(u,packs,stock);render(<BarresPromo t={tFr} prixMeilleur="Ton prix est déjà meilleur" promos={r.promos} mots={mots} onChoisir={()=>{}}/>);expect(screen.getByRole('button',{name:/PACK FOLIE.*Tu gagnes 40/})).toBeDisabled();expect(screen.getByRole('button',{name:/4 PAIRES.*Tu gagnes 40/})).toBeDisabled();expect(u.reduce((s,p)=>s+p.prix,0)-r.remise).toBe(32000);});
const cas=[
 {n:[0,0,0],remise:0,libelles:['cachee','cachee']},
 {n:[1,0,0],remise:0,libelles:['un sac et un vêtement','3 paires']},
 {n:[0,1,0],remise:0,libelles:['une paire et un vêtement','cachee']},
 {n:[1,1,0],remise:0,libelles:['un vêtement','3 paires']},
 {n:[1,1,1],remise:4000,libelles:['40','4 paires']},
 {n:[4,0,0],remise:4000,libelles:['une paire, un sac et un vêtement','40']},
 {n:[4,1,1],remise:4000,libelles:['40','une paire']},
 {n:[5,1,1],remise:8000,libelles:['40','40']},
 {n:[8,0,0],remise:8000,libelles:['une paire, un sac et un vêtement','80']},
];
for(const c of cas)it(`barres indépendantes : ${c.n.join('/')}`,()=>{const u=['ch','sa','ve'].flatMap((id,i)=>Array.from({length:c.n[i]??0},()=>piece(id)));const r=calculePromos(u,packs,stock);expect(r.remise).toBe(c.remise);render(<BarresPromo t={tFr} prixMeilleur="Ton prix est déjà meilleur" promos={r.promos} mots={mots} onChoisir={()=>{}}/>);for(const [i,nom] of ['PACK FOLIE','4 PAIRES'].entries()){const l=c.libelles[i]!;if(l==='cachee')expect(screen.queryByRole('button',{name:new RegExp('^'+nom)})).toBeNull();else expect(screen.getByRole('button',{name:new RegExp('^'+nom)})).toHaveTextContent(l);} });
it('sac moins cher : barre mixte reste affichée',()=>{const mix={...packs[0]!,prix:24000};const disponibles=[{...stock[0]!,prix:6000},{...stock[1]!,prix:10000},{...stock[2]!,prix:10000}];const avant=calculePromos([piece('ch')],[mix],disponibles);const apres=calculePromos([piece('ch'),{...piece('sa'),prix:4000}],[mix],disponibles);expect(avant.promos[0]?.visible).toBe(true);expect(apres.promos[0]?.visible).toBe(true);expect(apres.promos[0]?.cases.filter(c=>c.unite)).toHaveLength(2);expect(apres.remise).toBe(0);});
it('complet sans gain : ton prix est déjà meilleur',()=>{const u=['ch','sa','ve'].map(id=>({...piece(id),prix:4000}));const r=calculePromos(u,packs,stock);render(<BarresPromo t={tFr} prixMeilleur="Ton prix est déjà meilleur" promos={r.promos} mots={mots} onChoisir={()=>{}}/>);expect(screen.getByRole('button',{name:/^PACK FOLIE/})).toHaveTextContent('Ton prix est déjà meilleur');expect(r.remise).toBe(0);});

it('cacher la bulle conserve la remise calculée',()=>{const r=calculePromos(['ch','sa','ve'].map(piece),packs,stock);render(<BarresPromo t={tFr} prixMeilleur="meilleur" promos={r.promos} mots={mots} reglages={{mix:{visible:false}}} onChoisir={()=>{}}/>);expect(screen.queryByRole('button',{name:/^PACK FOLIE/})).toBeNull();expect(r.remise).toBe(4000);});
it('ordre visuel et texte NL ne changent pas les packs',()=>{const r=calculePromos([piece('ch')],packs,stock);render(<BarresPromo t={tFr} langue="nl" prixMeilleur="meilleur" promos={r.promos} mots={mots} reglages={{mix:{ordre:2},quatre:{ordre:1,ajouter:{nl:'Controle {articles}'}}}} onChoisir={()=>{}}/>);expect(screen.getAllByRole('button',{name:/^(PACK FOLIE|4 PAIRES)/})[0]).toHaveTextContent('4 PAIRES');expect(screen.getByRole('button',{name:/^4 PAIRES/})).toHaveTextContent('Controle 3 paires');expect(r.remise).toBe(0);});
