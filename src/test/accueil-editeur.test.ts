import { compterGrains } from "@/components/site/bulles-moteur";
import { describe, expect, it } from "vitest";
import { action, annuler, changementsAccueil, totalSepare, datePourChamp, dateDepuisChamp, filtreVisuel, lireVisuels, objetVisuel, sauvegardeAccueil, type ProjetAccueil } from "@/lib/accueil-editeur";
import { composerAccueil, type LigneBulle } from "@/lib/accueil";
const id="00000000-0000-4000-8000-000000000001";
const bulle={id,type:'promo' as const,pack_id:null,categorie_id:null,titre:'Titre',titre_nl:'',titre_en:'',sous_titre:'',sous_titre_nl:'',sous_titre_en:'',prix_centimes:5000,couleur:'noir' as const,type_photo:'sans_fond' as const,lien:'',actif:true,ordre:1,photos:[],reglages_visuels:{}};
describe('brouillon de l’accueil',()=>{
 it('40 actions maximum et Annuler revient à une seule action',()=>{let h={present:0,passe:[] as number[]};for(let n=1;n<=50;n++)h=action(h,n);expect(h.passe).toHaveLength(40);expect(annuler(h).present).toBe(49);});
 it('un curseur glissé est une seule action',()=>{let h={present:0,passe:[] as number[]};h=action(h,10);h=action(h,20,true);h=action(h,30,true);expect(h.passe).toEqual([0]);expect(annuler(h).present).toBe(0);});
 it('aucune modification : rien n’est envoyé au serveur',()=>{const p:ProjetAccueil={bulles:[bulle],packs:[]};expect(changementsAccueil(p,p)).toEqual({bulles:[],packs:[],supprimees:[]});});
 it('seule la bulle modifiée est envoyée et un prix affiché ne change pas son prix numérique',()=>{const a:ProjetAccueil={bulles:[bulle],packs:[]};const b:ProjetAccueil={bulles:[{...bulle,reglages_visuels:{prix_texte:'Offre spéciale'}}],packs:[]};const c=changementsAccueil(a,b);expect(c.bulles[0]?.prix_centimes).toBe(5000);expect(c.bulles[0]?.reglages_visuels.prix_texte).toBe('Offre spéciale');});
 it('six objets acceptés, sept refusés',()=>{const photo={chemin:'a'.repeat(32),place:'devant',centre_x:50,centre_y:50,zoom:1,largeur:1200,hauteur:1600};expect(sauvegardeAccueil.safeParse({bulles:[{...bulle,photos:Array.from({length:6},()=>photo)}],packs:[],supprimees:[]}).success).toBe(true);expect(sauvegardeAccueil.safeParse({bulles:[{...bulle,photos:Array.from({length:7},()=>photo)}],packs:[],supprimees:[]}).success).toBe(false);});
 it('garde les bornes demandées des objets',()=>{expect(objetVisuel.safeParse({taille:110,rotation:-45,flou:100,assombrir:90,x:0,y:100,zoom:300}).success).toBe(true);for(const v of [{taille:111},{rotation:46},{assombrir:91},{zoom:301},{x:-1}])expect(objetVisuel.safeParse(v).success).toBe(false);});
 it('les titres et prix vides sont acceptés',()=>{expect(sauvegardeAccueil.safeParse({bulles:[{...bulle,titre:'',sous_titre:'',reglages_visuels:{prix_texte:''}}],packs:[],supprimees:[]}).success).toBe(true);});
 it('les réglages absents restent absents et les injections de couleur sont refusées',()=>{expect(lireVisuels({})).toEqual({});expect(lireVisuels({fond:'url(https://exemple.test)'})).toEqual({});});
 it('le filtre respecte exactement la taille et la hauteur choisies',()=>{expect(filtreVisuel({cercleTaille:80,cercleHauteur:30})).toBe('radial-gradient(ellipse 80% 80% at 50% 30%, transparent 28%, rgba(0,0,0,.6) 62%, #000 92%)');});
 it('le réglage initial vide ne change aucune donnée de l’accueil client',()=>{const ligne:LigneBulle={...bulle,sous_titre:null,photos:[]};expect(composerAccueil([ligne],[],[],0)).toEqual(composerAccueil([{...ligne,reglages_visuels:{}}],[],[],0));});
 it('les six nouvelles copies nettes arrivent au rendu public',()=>{const photos=Array.from({length:6},(_,i)=>({chemin:(i+1).toString(16).padStart(32,'0')+'n',place:'devant',centre_x:50,centre_y:50,zoom:1,largeur:480,hauteur:640,ordre:i}));const ligne:LigneBulle={...bulle,sous_titre:null,photos};expect(composerAccueil([ligne],[],[],0).promos[0]?.photos).toHaveLength(6);});
});

it("poussière : zéro, départ identique et maximum borné",()=>{expect(compterGrains(0,false)+compterGrains(0,true)).toBe(0);expect([compterGrains(50,false),compterGrains(50,true)]).toEqual([38,7]);expect([compterGrains(100,false),compterGrains(100,true)]).toEqual([76,14]);});
it("prix séparés avec quantités et produits cochés",()=>{expect(totalSepare([{categorie_id:"ch",quantite:2,produits_autorises:["b"]}],[{id:"a",categorie_id:"ch",prix_centimes:3000},{id:"b",categorie_id:"ch",prix_centimes:6000}])).toBe(12000);expect(totalSepare([{categorie_id:"sa",quantite:1,produits_autorises:[]}],[])).toBeNull();});

it("dates facultatives : conserve l’heure locale du formulaire",()=>{const d=new Date(2026,11,25,17,30);expect(datePourChamp(d.toISOString())).toBe("2026-12-25T17:30");expect(dateDepuisChamp("2026-12-25T17:30")).toBe(d.toISOString());expect(dateDepuisChamp("")).toBeNull();});
