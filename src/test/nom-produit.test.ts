import {describe,it,expect} from 'vitest';
import {nomProduit,cleMarque,proposerIdentite,identiteValide} from '@/lib/nom-produit';
describe('identité produit',()=>{
 it('refuse un modèle vide pour toute catégorie',()=>expect(identiteValide({modele:'  ',marqueId:'n',chaussure:false})).toBe(false));
 it('impose une marque aux chaussures, sacs et vêtements',()=>{for(const chaussure of [true,false]){expect(identiteValide({modele:'Cabine',marqueId:null,chaussure})).toBe(false);expect(identiteValide({modele:'Cabine',marqueId:'n',chaussure})).toBe(true);}});
 it('assemble marque et modèle',()=>expect(nomProduit({nom:'Ancien',modele:'Air',marque:{nom:'Nike'},chaussure:true})).toBe('Nike Air'));
 it('conserve ancien nom sans modèle',()=>expect(nomProduit({nom:'Ancien',modele:'',marque:{nom:'Nike'}})).toBe('Ancien'));
 it('affiche le modèle disponible même sans marque pour un ancien produit',()=>expect(nomProduit({nom:'Ancien',modele:'Air',chaussure:true})).toBe('Air'));
 it('accepte un article non chaussure sans marque',()=>expect(nomProduit({nom:'Ancien',modele:'Cabine'})).toBe('Cabine'));
 it('normalise espaces et casse',()=>expect(cleMarque('  NIKE  sport ')).toBe('nike sport'));
 it('ne propose que des marques connues sans modifier la source',()=>{const marques=[{id:'n',nom:'Nike'}];expect(proposerIdentite('Nike Air',marques)).toEqual({marqueId:'n',modele:'Air'});expect(proposerIdentite('Inconnu Air',marques).marqueId).toBeNull();expect(marques).toEqual([{id:'n',nom:'Nike'}]);});
});
