import {useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {toast} from 'sonner';
import {supabase} from '@/lib/backend-panel';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {chargerMarques} from './ChoixMarque';
import {a,useLanguePanel} from './langue-panel';

export function GestionMarques(){useLanguePanel();
 const qc=useQueryClient();
 const marques=useQuery({queryKey:['admin','marques'],queryFn:chargerMarques});
 const [edition,setEdition]=useState<string|null>(null),[nom,setNom]=useState('');
 const action=useMutation({mutationFn:async({id,supprimer}:{id:string;supprimer:boolean})=>{
  if(!supprimer&&(!nom.trim()||nom.trim().length>60))throw new Error(a('Nom de marque invalide.'));
  const requete=supprimer?supabase.from('marques').delete().eq('id',id):supabase.from('marques').update({nom:nom.trim().replace(/\s+/g,' ')}).eq('id',id);
  const {data,error}=await requete.select('id').single();
  if(error)throw new Error(a(error.code==='23503'?'Cette marque est utilisée par des produits.':error.code==='23505'?'Cette marque existe déjà.':supprimer?'Marque non supprimée.':'Marque non modifiée.'));
  return data;
 },onSuccess:async()=>{setEdition(null);await Promise.all([qc.invalidateQueries({queryKey:['admin','marques']}),qc.invalidateQueries({queryKey:['admin','produits']}),qc.invalidateQueries({queryKey:['admin','produit']}),qc.invalidateQueries({queryKey:['catalogue']}),qc.invalidateQueries({queryKey:['panier']})]);},onError:e=>toast.error(a(e.message))});
 return <section className="mt-3 space-y-2 rounded-3xl bg-card p-4" aria-label={a('Marques')}><h2 className="font-semibold">{a('Marques')}</h2>{marques.isError?<p role="alert">{a(marques.error.message)}</p>:marques.isPending?<p role="status">{a('Chargement…')}</p>:!marques.data.length?<p>{a('Aucune marque.')}</p>:<ul className="space-y-3">{marques.data.map(m=><li key={m.id} className="flex flex-wrap items-center gap-2">{edition===m.id?<><Input aria-label={a('Marque')} maxLength={60} className="h-12 min-w-0 flex-1 text-base" value={nom} onChange={e=>setNom(e.target.value)}/><Button type="button" disabled={action.isPending||!nom.trim()} onClick={()=>action.mutate({id:m.id,supprimer:false})}>{a('Enregistrer')}</Button><Button type="button" variant="outline" onClick={()=>setEdition(null)}>{a('Annuler')}</Button></>:<><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{m.nom}</span><Button type="button" variant="outline" disabled={action.isPending} onClick={()=>{setEdition(m.id);setNom(m.nom);}}>{a('Renommer')}</Button><Button type="button" variant="outline" disabled={action.isPending} onClick={()=>action.mutate({id:m.id,supprimer:true})}>{a('Supprimer')}</Button></>}</li>)}</ul>}</section>;
}