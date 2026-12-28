import {useState} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {toast} from 'sonner';
import {supabase} from '@/lib/backend-panel';
import {proposerIdentite} from '@/lib/nom-produit';
import {completerLesIdentites} from '@/lib/produits-admin.functions';
import {ChoixMarque,chargerMarques} from './ChoixMarque';
import {Input} from '@/components/ui/input';
import {Button} from '@/components/ui/button';
import {a,useLanguePanel} from './langue-panel';
async function lireACompleter(){const lignes=[];for(let debut=0;;debut+=1000){const {data,error}=await supabase.from('produits').select('id,nom,reference,modele,marque_id,categories(type_taille)').or('marque_id.is.null,modele.is.null,modele.eq.').order('reference').range(debut,debut+999);if(error)throw new Error(a('Produits non chargés.'));lignes.push(...data);if(data.length<1000)return lignes;}}
type Ligne=Awaited<ReturnType<typeof lireACompleter>>[number];
export function CompleterMarques(){useLanguePanel();const produits=useQuery({queryKey:['admin','produits','identites'],queryFn:lireACompleter});const marques=useQuery({queryKey:['admin','marques'],queryFn:chargerMarques});if(produits.isError||marques.isError)return <p role="alert">{a(produits.error?.message??marques.error?.message??'Une erreur est survenue.')}</p>;if(!produits.data||!marques.data)return <p role="status">{a('Chargement…')}</p>;return <Edition key={produits.data.map(p=>`${p.id}:${p.marque_id}:${p.modele}`).join('|')} lignes={produits.data} marques={marques.data}/>;}
function Edition({lignes,marques}:{lignes:Ligne[];marques:{id:string;nom:string}[]}){
 useLanguePanel();const qc=useQueryClient(),envoyer=useServerFn(completerLesIdentites);
 const [choisis,setChoisis]=useState<string[]>([]);
 const [valeurs,setValeurs]=useState(()=>Object.fromEntries(lignes.map(p=>{const proposition=proposerIdentite(p.nom,marques);return [p.id,{marqueId:p.marque_id??proposition.marqueId,modele:p.modele?.trim()||proposition.modele.slice(0,40)}];})));
 const sauvegarde=useMutation({mutationFn:(ids:string[])=>envoyer({data:{lignes:ids.map(id=>({id,marqueId:valeurs[id]?.marqueId??null,modele:valeurs[id]?.modele??''}))}}),onSuccess:async()=>{await qc.invalidateQueries({queryKey:['admin','produits']});await qc.invalidateQueries({queryKey:['admin','produit']});await qc.invalidateQueries({queryKey:['catalogue']});setChoisis([]);toast.success(a('Produit enregistré.'));},onError:e=>toast.error(a(e.message))});
 const valide=(id:string)=>{const p=lignes.find(p=>p.id===id);return Boolean(valeurs[id]?.modele.trim()&&valeurs[id]?.marqueId);};
 return <section className="mt-4 space-y-3" aria-label={a('Marque à compléter')}><h2 className="font-semibold">{a('Marque à compléter')} ({lignes.length})</h2><p>{a('Propositions non enregistrées')}</p><Button type="button" disabled={!choisis.length||choisis.some(id=>!valide(id))||sauvegarde.isPending} onClick={()=>sauvegarde.mutate(choisis)}>{a('Valider la sélection')}</Button>{lignes.map(p=><div key={p.id} className="space-y-3 rounded-3xl bg-card p-4"><label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={choisis.includes(p.id)} onChange={e=>setChoisis(v=>e.target.checked?[...v,p.id]:v.filter(id=>id!==p.id))}/>{p.reference}</label><p>{a('Ancien titre')} : {p.nom}</p><ChoixMarque valeur={valeurs[p.id]?.marqueId??null} onChange={marqueId=>setValeurs(v=>({...v,[p.id]:{modele:v[p.id]?.modele??'',marqueId}}))}/><label className="block">{a('Modèle')}<Input className="h-12 text-base" maxLength={40} value={valeurs[p.id]?.modele??''} onChange={e=>setValeurs(v=>({...v,[p.id]:{marqueId:v[p.id]?.marqueId??null,modele:e.target.value}}))}/></label><Button type="button" disabled={!valide(p.id)||sauvegarde.isPending} onClick={()=>sauvegarde.mutate([p.id])}>{a('Valider')}</Button></div>)}</section>;
}
