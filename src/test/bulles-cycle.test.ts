import { expect,it } from 'vitest';
import { phaseBulle } from '@/lib/bulles-cycle';
it('promo : une phase cachée commune, sans changer les sept secondes',()=>{expect(phaseBulle(0,true)).toBe('arrivee');expect(phaseBulle(1500,true)).toBe('affiche');expect(phaseBulle(5500,true)).toBe('depart');expect(phaseBulle(6500,true)).toBe('cache');expect(phaseBulle(6999,true)).toBe('cache');expect(phaseBulle(7000,true)).toBe('arrivee');});
it('catégorie : tout le texte caché de 7 à 14 %, cycle neuf secondes',()=>{expect(phaseBulle(629,false)).toBe('depart');expect(phaseBulle(630,false)).toBe('cache');expect(phaseBulle(1259,false)).toBe('cache');expect(phaseBulle(1260,false)).toBe('arrivee');expect(phaseBulle(2000,false)).toBe('affiche');expect(phaseBulle(9000,false)).toBe('depart');});
