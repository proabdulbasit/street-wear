import {prixPanel} from "./langue-panel";
import {useEffect,useRef,useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {getRouteApi} from '@tanstack/react-router';
import {toast} from 'sonner';
import {BarresPromo,type Mots} from '@/components/site/BarresPromo';
import {Input} from '@/components/ui/input';
import {validerBullesPack,copierDesign,lireReglagesBarre,jetonsBarreValides,contrasteBarre,type BarreEditeur,type ReglagesBarre} from '@/lib/barres-panier';
import {enregistrerBullesPack} from '@/lib/barres-admin.functions';
import {etatPanier} from '@/lib/panier.functions';
import {envoyerPhotoProduit} from '@/lib/photos-envoi';

import {interpoler} from '@/lib/catalogue';
import {texteDeSecours} from '@/lib/textes-secours';
import type {Promo} from '@/lib/promos';
import type {AccueilAdmin} from './donnees-accueil';
import {supabase} from '@/lib/backend-panel';
import {Champ,Curseur} from './EditeurAccueil';
import {a,useLanguePanel} from './langue-panel';
import './barres-editeur.css';
import {useClavier} from '@/hooks/use-clavier';

type Langue='fr'|'nl'|'en';
const route=getRouteApi('/admin');
export function barresDepuis(d:AccueilAdmin):BarreEditeur[]{return d.packs.filter(p=>p.lignes.length>0).map(p=>({id:p.id,nom:p.nom,prix_centimes:p.prix_centimes,afficher_panier:p.afficher_panier,ordre:p.ordre,reglages:(()=>{const r=lireReglagesBarre(p.reglages_barre);return {...r,nom:{fr:r.nom?.fr??p.nom,nl:r.nom?.nl??'',en:r.nom?.en??''}};})()}));}
export function EditeurBarres({donnees,onQuitter,onModifie,onEnregistre}:{donnees:AccueilAdmin;onQuitter:()=>void;onModifie:(v:boolean)=>void;onEnregistre:()=>Promise<void>}){
 useLanguePanel();const navigate=route.useNavigate();
 const [base,setBase]=useState(()=>barresDepuis(donnees));
 const [brouillon,setBrouillon]=useState(base);
 const [choisie,choisir]=useState(base[0]?.id??'');
 const [etat,setEtat]=useState(0),[langue,setLangue]=useState<Langue>('fr');
 const [onglet,setOnglet]=useState<'textes'|'couleurs'|'agencement'>('textes');
 const [erreur,setErreur]=useState(''),[envoi,setEnvoi]=useState(false),[progression,setProgression]=useState(0);
 const [reessai,setReessai]=useState<{f:File;id:string}|null>(null);
 const [couleurs,setCouleurs]=useState<Record<string,string>>({});
 const racine=useRef<HTMLDivElement>(null),apercu=useRef<HTMLDivElement>(null),fichier=useRef<HTMLInputElement>(null);
 const zone=useRef<HTMLDivElement>(null),barre=useRef<HTMLElement>(null);
 useClavier(true,zone,barre);
 const qc=useQueryClient(),enregistrer=useServerFn(enregistrerBullesPack),lireEtat=useServerFn(etatPanier);
 const exemple=useQuery({queryKey:['admin','barres','apercu'],queryFn:async()=>{
  const [panier,textes]=await Promise.all([lireEtat({data:{lignes:[]}}),supabase.from('textes').select('cle,fr,nl,en')]);
  if(textes.error)throw new Error(a('Lecture des phrases impossible.'));return {panier,textes:textes.data};
 }});
 const sauvegarde=useMutation({mutationFn:enregistrer});
 const b=brouillon.find(p=>p.id===choisie),r=b?.reglages??{};
 const modifie=JSON.stringify(base)!==JSON.stringify(brouillon),occupe=envoi||sauvegarde.isPending;
 const valide=brouillon.every(p=>jetonsBarreValides(p.reglages));
 useEffect(()=>onModifie(modifie),[modifie,onModifie]);
 function regler(c:Partial<ReglagesBarre>,id=choisie){setBrouillon(v=>v.map(p=>p.id===id?{...p,reglages:{...p.reglages,...c}}:p));setErreur('');}
 const t=(cle:string,v?:Record<string,string|number>)=>{const ligne=exemple.data?.textes.find(t=>t.cle===cle);return interpoler(ligne?(ligne[langue]||ligne.fr):texteDeSecours(cle,langue),v);};
 const mots:Mots=Object.fromEntries(donnees.categories.map(c=>[c.id,{un:(langue==='nl'?c.mot_nl:langue==='en'?c.mot_en:c.mot_fr)||c.mot_fr,plusieurs:(langue==='nl'?c.pluriel_nl:langue==='en'?c.pluriel_en:c.pluriel_fr)||c.pluriel_fr}]));
 const promos:Promo[]=brouillon.map(p=>{
  const pack=donnees.packs.find(x=>x.id===p.id)!;
  const cases=pack.lignes.flatMap(l=>Array.from({length:l.quantite},()=>{const article=exemple.data?.panier.stock.find(s=>s.categorieId===l.categorie_id&&s.quantite>0);return {categorieId:l.categorie_id,unite:null,photo:article?.photo??''};})).map((c,i)=>({...c,unite:etat===2||etat===1&&i===0?{id:'apercu-'+i,categorieId:c.categorieId,prix:0,photo:c.photo}:null}));
  return {pack:{id:p.id,nom:p.nom,prix:p.prix_centimes,lignes:pack.lignes.map(l=>({categorieId:l.categorie_id,quantite:l.quantite}))},fois:etat===2?1:0,remise:exemple.data?.panier.packs.find(x=>x.id===p.id)?.economie?.maxi??0,cases,visible:true};
 });
 useEffect(()=>{
  const barre=apercu.current?.querySelector('.bp-barre'),phrase=barre?.querySelector('small'),rond=barre?.querySelector('.bp-rond>span');if(!barre||!phrase||!rond||Object.keys(couleurs).length)return;
  const hex=(valeur:string)=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=1;const c=canvas.getContext('2d');if(!c)return '';c.fillStyle=valeur;c.fillRect(0,0,1,1);return '#'+[...c.getImageData(0,0,1,1).data].slice(0,3).map(v=>v.toString(16).padStart(2,'0')).join('');};
  setCouleurs({fond:hex(getComputedStyle(barre).backgroundColor),texte:hex(getComputedStyle(barre).color),accent:hex(getComputedStyle(phrase).color),vide:hex(getComputedStyle(rond).backgroundColor)});
 },[exemple.data,couleurs]);
 async function envoyer(f:File,id=choisie){setEnvoi(true);setErreur('');setReessai(null);try{const ph=await envoyerPhotoProduit(f,{progression:setProgression});regler({photo:ph.chemin},id);}catch(e){setErreur(e instanceof Error?e.message:a('L’envoi a échoué.'));setReessai({f,id});}finally{setEnvoi(false);}}
 async function terminer(){setErreur('');try{
  if(!valide)throw new Error(a('Ajoute le repère automatique dans la phrase.'));
  const barres=brouillon.map(p=>({id:p.id,reglages:p.reglages}));
  await sauvegarde.mutateAsync({data:validerBullesPack({barres})});
  await onEnregistre();await qc.invalidateQueries({queryKey:['panier']});
  setBase(brouillon);onModifie(false);toast.success(a('Enregistré'));
 }catch(e){setErreur(e instanceof Error?e.message:a('Enregistrement impossible.'));}}
 function quitter(){if(!modifie||window.confirm(a('Quitter sans enregistrer tes changements ?'))){onModifie(false);onQuitter();}}
 function annuler(){if(!modifie||window.confirm(a('Quitter sans enregistrer tes changements ?'))){setBrouillon(base);setErreur('');onModifie(false);}}
 function deplacer(sens:number){if(!b)return;const liste=[...brouillon].sort((a,b)=>(a.reglages.ordre??a.ordre)-(b.reglages.ordre??b.ordre));const index=liste.findIndex(p=>p.id===b.id),autre=liste[index+sens];if(!autre)return;[liste[index],liste[index+sens]]=[autre,b];setBrouillon(v=>v.map(p=>({...p,reglages:{...p.reglages,ordre:liste.findIndex(l=>l.id===p.id)}})));}
 const curseur=(nom:string,cle:'tailleNom'|'taillePhrase'|'tailleRonds'|'arrondi'|'hauteur',defaut:number,min:number,max:number)=><Curseur nom={a(nom)} valeur={r[cle]??defaut} changer={v=>regler({[cle]:v})} min={min} max={max} debut={()=>{}} fin={()=>{}}/>;
 const departTexte=(k:'ajouter'|'gagne'|'meilleur',l:Langue)=>{const cle=k==='ajouter'?'panier.promo.ajouter':k==='gagne'?'panier.promo.gagne':'panier.prix_deja_meilleur';const ligne=exemple.data?.textes.find(t=>t.cle===cle);return (ligne?(ligne[l]||ligne.fr):texteDeSecours(cle,l)).replaceAll('{prix}','{montant}');};
 const texte=(k:'nom'|'ajouter'|'gagne'|'meilleur',l:Langue)=>r[k]?.[l]??(k==='nom'?'':departTexte(k,l));
 const langues=<div className="ab-boutons">{(['fr','nl','en'] as const).map(l=><button type="button" key={l} aria-pressed={langue===l} onClick={()=>setLangue(l)}>{l.toUpperCase()}</button>)}</div>;
 const fond=r.fond??couleurs['fond'],couleurTexte=r.texte??couleurs['texte'],accent=r.accent??couleurs['accent'];
 const difficile=fond&&couleurTexte&&accent&&(contrasteBarre(fond,couleurTexte)<4.5||contrasteBarre(fond,accent)<4.5);
 return <div ref={racine} className="accueil-editeur ab-editeur" data-testid="editeur-barres">
  <section className="ae-apercu ab-apercu" aria-label={a('Aperçu en direct')}><header className="ab-entete"><button type="button" onClick={quitter}>{a('Retour')}</button><strong>{a('Bulles du pack')}</strong></header><div ref={apercu} className="ab-telephone"><BarresPromo promos={promos} mots={mots} t={t} langue={langue} prixMeilleur={t('panier.prix_deja_meilleur')} reglages={Object.fromEntries(brouillon.map(b=>[b.id,{...b.reglages,visible:true}]))} onChoisir={()=>{}} onEditer={choisir}/></div><div className="ab-boutons">{['Vide','En cours','Gagnée'].map((nom,i)=><button type="button" key={nom} aria-pressed={etat===i} onClick={()=>setEtat(i)}>{a(nom)}</button>)}</div>{langues}</section>
  <section className="ae-panneau"><div ref={zone} className="ae-defile" inert={occupe}><nav className="ae-bulles" aria-label={a('Choix de la bulle')}>{brouillon.map(p=><button key={p.id} type="button" aria-pressed={p.id===choisie} onClick={()=>choisir(p.id)}>{p.nom}{p.reglages.visible===false?' · '+a('Cachée'):''}</button>)}</nav>
   <nav className="ab-onglets" aria-label={a('Réglages de la bulle')}>{(['textes','couleurs','agencement'] as const).map((k,i)=><button type="button" key={k} aria-pressed={onglet===k} onClick={()=>setOnglet(k)}>{a(['Textes','Couleurs','Agencement'][i]??k)}</button>)}</nav>
   {(erreur||exemple.isError)&&<div className="ae-erreur" role="alert">{a(erreur||'Lecture du panier impossible.')}<button type="button" onClick={()=>void(reessai?envoyer(reessai.f,reessai.id):exemple.isError?exemple.refetch():terminer())}>{a('Réessayer')}</button></div>}{envoi&&<p role="status">{a('Envoi…')} {progression} %</p>}
   {b&&<div className="ae-sections ab-sections"><section><p>{a('Prix du pack')} : <strong>{prixPanel(b.prix_centimes)}</strong></p><button type="button" onClick={()=>{if(!modifie||window.confirm(a('Quitter sans enregistrer tes changements ?'))){onModifie(false);void navigate({to:'.',search:prev=>({...prev,pack:b.id})});}}}>{a('Modifier le prix dans la fiche pack')}</button></section>
    {onglet==='textes'&&<section>{(['nom','ajouter','gagne','meilleur'] as const).map((k,i)=><div key={k}>{(['fr','nl','en'] as const).map((l,j)=>{const valeur=texte(k,l),jeton=k==='ajouter'?'{articles}':k==='gagne'?'{montant}':null;const manque=jeton&&valeur.trim()&&!valeur.includes(jeton)&&!(k==='gagne'&&valeur.includes('{prix}'));const nom=k==='nom'?a(['Nom en français','Nom en néerlandais','Nom en anglais'][j]??'Nom'):a(['Nom','Phrase quand il manque un article','Phrase quand c’est gagné','Phrase quand le prix est déjà meilleur'][i]??k)+' — '+a(['Français','Néerlandais','Anglais'][j]??l);return <div key={l}><label className="ae-champ"><span>{nom}</span><Input className="min-h-11 w-full text-base md:text-base" value={valeur} maxLength={k==='nom'?80:240} onFocus={()=>setLangue(l)} onChange={e=>{setLangue(l);regler({[k]:{...r[k],[l]:Array.from(e.target.value).slice(0,k==='nom'?40:120).join('')}});}}/></label>{jeton&&<button type="button" className="ab-jeton whitespace-normal break-words" onClick={()=>{setLangue(l);regler({[k]:{...r[k],[l]:valeur+' '+jeton}});}}>{a(k==='ajouter'?'+ Article manquant':'+ Montant')}</button>}{manque&&<p role="alert">{a('Repère obligatoire')} : {jeton}</p>}</div>;})}</div>)}<p>{a('Nom vide : nom de la promo.')}</p></section>}
    {onglet==='couleurs'&&<section>{(['fond','texte','accent','vide'] as const).map((k,i)=><label key={k} className="ae-champ"><span>{a(['Fond','Texte','Couleur vive','Ronds vides'][i]??k)}</span><Input type="color" aria-label={a(['Fond','Texte','Couleur vive','Ronds vides'][i]??k)} value={r[k]??couleurs[k]??'#000000'} onChange={e=>regler({[k]:e.target.value})}/></label>)}{difficile&&<p role="status">{a('Le texte est difficile à lire : augmente le contraste.')}</p>}</section>}
    {onglet==='agencement'&&<section><label className="ae-champ">{a('Place des photos')}<select value={r.disposition??'droite'} onChange={e=>regler({disposition:e.target.value as 'droite'|'gauche'|'dessous'})}>{(['droite','gauche','dessous'] as const).map((v,i)=><option key={v} value={v}>{a(['À droite','À gauche','En dessous'][i]??v)}</option>)}</select></label><div className="ab-boutons"><button type="button" onClick={()=>deplacer(-1)}>{a('Monter')}</button><button type="button" onClick={()=>deplacer(1)}>{a('Descendre')}</button></div><label className="ab-visible"><input type="checkbox" checked={r.visible!==false} onChange={e=>regler({visible:e.target.checked})}/>{a('Afficher dans le panier')}</label><p>{a('Cacher la bulle ne change pas la remise.')}</p>{curseur('Taille du nom','tailleNom',14.5,12,17)}{curseur('Taille de la phrase','taillePhrase',12.5,12,15)}{curseur('Taille des ronds','tailleRonds',38,28,40)}{curseur('Hauteur','hauteur',60,56,84)}{curseur('Arrondi des coins','arrondi',18,0,30)}<button type="button" onClick={()=>fichier.current?.click()}>{a('Changer la photo')}</button><button type="button" onClick={()=>{const {photo:_p,...sans}=r;setBrouillon(v=>v.map(p=>p.id===b.id?{...p,reglages:sans}:p));}}>{a('Automatique : article en stock')}</button><input ref={fichier} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" hidden onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void envoyer(f);}}/><p>{a('Un article du panier garde toujours sa vraie photo.')}</p></section>}
   </div>}
  </div></section>
  <footer ref={barre} className="ab-pied"><button type="button" disabled={occupe||!modifie} onClick={annuler}>{a('Annuler')}</button><button type="button" disabled={occupe||!modifie||!valide} onClick={()=>void terminer()}>{a(sauvegarde.isPending?'Enregistrement…':'Enregistrer')}</button><details><summary aria-label={a('Autres actions')}>…</summary><div><button type="button" onClick={()=>{if(b)setBrouillon(v=>v.map(p=>p.id===b.id?{...p,reglages:{}}:p));}}>{a('Revenir au départ')}</button><button type="button" onClick={()=>{const autre=brouillon.find(p=>p.id!==b?.id);if(autre)regler(copierDesign(r,autre.reglages),autre.id);}}>{a('Copier le design sur l’autre bulle')}</button></div></details></footer>
 </div>;
}
