import {expect,it} from 'vitest';
import {copierDesign,phraseBarre,photoRond,reglagesBarre,jetonsBarreValides,texteBarre,contrasteBarre,nomBulle,validerBullesPack} from '@/lib/barres-panier';
it('une pièce du panier garde sa vraie photo',()=>{expect(photoRond({categorieId:'c',photo:'/ancienne',unite:{id:'p',categorieId:'c',prix:100,photo:'/vraie'}},{photo:'0123456789abcdef0123456789abcdefn'})).toBe('/vraie');});
it('une case vide accepte la photo envoyée',()=>{expect(photoRond({categorieId:'c',photo:'/auto',unite:null},{photo:'0123456789abcdef0123456789abcdefn'})).toBe('/images/p/0123456789abcdef0123456789abcdefn_960.webp');});
it('le montant et les manquants sont automatiques',()=>{expect(phraseBarre({ajouter:{fr:'Encore {articles}'}},'ajouter','fr','3 paires','secours')).toBe('Encore 3 paires');expect(phraseBarre({gagne:{fr:'Gain'}},'gagne','fr','40 €','secours')).toBe('Gain 40 €');});
it('une traduction vide reprend le français',()=>{expect(phraseBarre({ajouter:{fr:'Ajoute {articles}',nl:''}},'ajouter','nl','een tas','secours')).toBe('Ajoute een tas');});
it('copier le design ne copie pas les phrases',()=>{expect(copierDesign({fond:'#123456',ajouter:{fr:'source'}},{ajouter:{fr:'cible'},gagne:{fr:'Gain {prix}'}})).toEqual({fond:'#123456',ajouter:{fr:'cible'},gagne:{fr:'Gain {prix}'}});});
it('les bornes des tailles sont contrôlées',()=>{expect(reglagesBarre.safeParse({tailleNom:16,taillePhrase:14,tailleRonds:40,arrondi:30,hauteur:80}).success).toBe(true);expect(reglagesBarre.safeParse({tailleNom:18}).success).toBe(false);expect(reglagesBarre.safeParse({tailleRonds:41}).success).toBe(false);expect(reglagesBarre.safeParse({hauteur:51}).success).toBe(false);});

it('le jeton montant se remplit sans traduire le nom',()=>{expect(phraseBarre({gagne:{nl:'Je wint {montant}'}},'gagne','nl','40 €','secours')).toBe('Je wint 40 €');expect(texteBarre({nom:{nl:''}},'nom','nl','COMBO DEAL')).toBe('COMBO DEAL');});
it('les phrases sans leur repère bloquent la sauvegarde',()=>{expect(jetonsBarreValides({ajouter:{nl:'Voeg toe'}})).toBe(false);expect(jetonsBarreValides({gagne:{fr:'Tu gagnes'}})).toBe(false);expect(jetonsBarreValides({ajouter:{fr:'Ajoute {articles}'},gagne:{en:'You save {montant}'}})).toBe(true);expect(jetonsBarreValides({})).toBe(true);});
it('copier garde visibilité ordre et textes de la cible',()=>expect(copierDesign({visible:false,ordre:9,fond:'#123456',nom:{fr:'source'},meilleur:{fr:'source'}},{visible:true,ordre:2,nom:{fr:'cible'},meilleur:{fr:'cible'}})).toEqual({visible:true,ordre:2,fond:'#123456',nom:{fr:'cible'},meilleur:{fr:'cible'}}));
it('le contraste signale les couleurs identiques',()=>{expect(contrasteBarre('#000000','#000000')).toBe(1);expect(contrasteBarre('#000000','#ffffff')).toBe(21);});

it('copier un design par défaut efface les anciennes couleurs',()=>expect(copierDesign({},{fond:'#123456',nom:{fr:'cible'}})).toEqual({nom:{fr:'cible'}}));
it('les noms vides et spéciaux sont acceptés jusqu’à 40 caractères et les phrases jusqu’à 120',()=>{
 const id='155440c7-636e-4586-bcd9-0d944d90f938';
 const reglages={nom:{fr:'',nl:"4 / PAAR · × é l'été 👟",en:'👟'.repeat(40)},ajouter:{fr:''},gagne:{nl:''},meilleur:{en:'👟'.repeat(120)},fond:'#123456'};
 expect(validerBullesPack({barres:[{id,reglages}]}).barres[0]?.reglages).toEqual(reglages);
 expect(()=>validerBullesPack({barres:[{id,reglages:{nom:{nl:'👟'.repeat(41)}}}]})).toThrow('40 caractères');
 expect(()=>validerBullesPack({barres:[{id,reglages:{meilleur:{en:'a'.repeat(121)}}}]})).toThrow('120 caractères');
});
it('le nom partagé suit la langue du client puis FR puis le nom promo sans modifier les textes',()=>{
 const r={nom:{fr:'4 PAIRES',nl:' 4 PAAR ',en:'4 PAIRS'}};
 expect(nomBulle(r,'nl','Promo')).toBe('4 PAAR');expect(nomBulle(r,'en','Promo')).toBe('4 PAIRS');
 expect(nomBulle({nom:{nl:' ',fr:'4 PAIRES'}},'nl','Promo')).toBe('4 PAIRES');
 expect(nomBulle({nom:{fr:'',nl:''}},'nl','Promo')).toBe('Promo');
 expect(r.nom.nl).toBe(' 4 PAAR ');
});
