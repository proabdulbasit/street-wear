import {verifierFrancais} from './traductions';
import { z } from 'zod';
import { normaliserNumeroWhatsapp } from './commande';
export const TABLES_REGLAGES=['apparence','reglages','categories','marques','codes_promo','villes_retrait','textes'] as const;
export type TableReglage=typeof TABLES_REGLAGES[number];
export type LigneReglage=Record<string,unknown>;
export type DonneesReglages={apparence:LigneReglage;reglages:LigneReglage;categories:LigneReglage[];marques:LigneReglage[];codes_promo:LigneReglage[];villes_retrait:LigneReglage[];textes:LigneReglage[];packs:LigneReglage[];usage_categories:LigneReglage;usage_marques:LigneReglage};
const ligne=z.record(z.string(),z.unknown());
export const donneesReglages=z.object({apparence:ligne,reglages:ligne,categories:z.array(ligne),marques:z.array(ligne),codes_promo:z.array(ligne),villes_retrait:z.array(ligne),textes:z.array(ligne),packs:z.array(ligne),usage_categories:ligne,usage_marques:ligne});
export const CHAMPS_REGLAGES:Record<TableReglage,string[]>={apparence:['nom_site','description','description_nl','description_en','logo','icone','couleur_noir','couleur_fond','couleur_accent','retrait_actif','livraison_active','livraison_min_articles','message_debut_whatsapp','message_debut_whatsapp_nl','message_debut_whatsapp_en','message_fin_whatsapp','message_fin_whatsapp_nl','message_fin_whatsapp_en'],reglages:['boutique_ouverte','photo_fermeture','photo_fermeture_mobile','photo_fermeture_pc','texte_fermeture','texte_fermeture_nl','texte_fermeture_en','numero_whatsapp'],categories:['nom_fr','nom_nl','nom_en','mot_fr','mot_nl','mot_en','pluriel_fr','pluriel_nl','pluriel_en','prefixe','type_taille','tailles','filtre_modele','conseil_taille','actif','ordre'],marques:['nom'],codes_promo:['code','type','valeur','cumul_pack','fin','max_utilisations','actif'],villes_retrait:['nom','nom_nl','nom_en','actif','ordre'],textes:['fr','nl','en']};
export type ActionReglage={table:TableReglage;id:string;action:'ajouter'|'modifier'|'supprimer';modifs:LigneReglage;attendu:LigneReglage};
export const idReglage=(table:TableReglage,r:LigneReglage)=>String(r[table==='textes'?'cle':'id']);
/** Les virgules séparent les tailles ; les espaces autour et les doublons sont retirés à la validation. */
export function decouperTailles(texte:string):string[]{return [...new Set(texte.split(',').map(x=>x.trim()).filter(Boolean))];}
export function actionsReglages(initial:DonneesReglages,nouveau:DonneesReglages):ActionReglage[]{
 if(!nouveau.apparence['retrait_actif']&&!nouveau.apparence['livraison_active'])throw new Error('Garde le retrait ou la livraison, ou ferme la boutique.');
 verifierFrancais(nouveau.apparence['description'],nouveau.apparence['description_nl'],nouveau.apparence['description_en']);
 for(const r of nouveau.categories)verifierFrancais(r['nom_fr'],r['nom_nl'],r['nom_en']);
 for(const r of nouveau.textes)verifierFrancais(r['fr'],r['nl'],r['en']);
 const n=normaliserNumeroWhatsapp(String(nouveau.reglages['numero_whatsapp']??''));if(n===null)throw new Error('Numéro WhatsApp invalide.');
 const prochain:DonneesReglages={...nouveau,reglages:{...nouveau.reglages,numero_whatsapp:n}};
 const resultat:ActionReglage[]=[];
 for(const table of TABLES_REGLAGES){const avant=table==='apparence'||table==='reglages'?[initial[table]]:initial[table],apres=table==='apparence'||table==='reglages'?[prochain[table]]:prochain[table];
  for(const r of apres){const id=idReglage(table,r),a=avant.find(x=>idReglage(table,x)===id),modifs:LigneReglage={},attendu:LigneReglage={};for(const cle of CHAMPS_REGLAGES[table])if(r[cle]!==undefined&&(!a||JSON.stringify(r[cle])!==JSON.stringify(a[cle]))){modifs[cle]=r[cle];attendu[cle]=a?.[cle]??null;}
   if(!Object.keys(modifs).length)continue;
   for(const [k,v] of Object.entries(modifs)){if(k.startsWith('couleur_'))z.string().regex(/^#[0-9a-f]{6}$/i).parse(v);else if(['actif','boutique_ouverte','retrait_actif','livraison_active','cumul_pack','filtre_modele','conseil_taille'].includes(k))z.boolean().parse(v);else if(['ordre','valeur','livraison_min_articles'].includes(k))z.number().int().min(k==='ordre'?0:1).max(1_000_000).parse(v);else if(k==='max_utilisations')z.number().int().min(1).nullable().parse(v);else if(k==='tailles')z.array(z.string().min(1).max(12)).max(60).parse(v);else if(k==='fin'){if(v!==null&&!Number.isFinite(Date.parse(String(v))))throw new Error('Date invalide.');}else if(v!==null)z.string().max(table==='textes'?10000:k.startsWith('message_')?300:k.startsWith('texte_fermeture')?2000:200).parse(v);}
   if(table==='codes_promo'){z.string().regex(/^[A-Z0-9]{3,20}$/).parse(r['code']);if(r['type']==='pourcent'&&Number(r['valeur'])>100)throw new Error('Le pourcentage ne dépasse pas 100.');}
   if(table==='marques')z.string().trim().min(1).max(60).parse(r['nom']);
   resultat.push({table,id,action:a?'modifier':'ajouter',modifs,attendu});
  }
  if(['categories','marques','codes_promo'].includes(table))for(const a of avant)if(!apres.some(r=>idReglage(table,r)===idReglage(table,a)))resultat.push({table,id:idReglage(table,a),action:'supprimer',modifs:{},attendu:{}});
 }
 return resultat;
}
export function contraste(a:string,b:string){const luminance=(h:string)=>{const v=h.replace('#','');const c=[0,2,4].map(i=>parseInt(v.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return(c[0]??0)*.2126+(c[1]??0)*.7152+(c[2]??0)*.0722;};const x=luminance(a),y=luminance(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
