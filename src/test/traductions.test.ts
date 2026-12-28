import {it,expect} from 'vitest';
import {traductionsManquantes,texteTraduit,verifierFrancais} from '@/lib/traductions';
it('repère seulement les traductions manquantes d’un texte français existant',()=>{expect(traductionsManquantes('Sac','Tas','')).toEqual(['en']);expect(traductionsManquantes('','', '')).toEqual([]);});
it('reprend le français si NL ou EN est vide',()=>{expect(texteTraduit('Sac','Tas','','nl')).toBe('Tas');expect(texteTraduit('Sac','Tas','','en')).toBe('Sac');});
it('refuse une traduction sans français',()=>{expect(()=>verifierFrancais('','Tas','')).toThrow('français');expect(()=>verifierFrancais('Sac','','')).not.toThrow();});
