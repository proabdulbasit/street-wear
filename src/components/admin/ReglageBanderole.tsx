import {a as traduirePanel} from "./langue-panel";
import {useState} from 'react';
import {toast} from 'sonner';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {supabase} from '@/lib/backend-panel';
import type {Database} from '@/integrations/supabase/types';
import {Banderole} from '@/components/site/Banderole';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {useLanguePanel} from './langue-panel';

type Valeurs=Pick<Database['public']['Tables']['banderole']['Row'],'texte_fr'|'texte_nl'|'texte_en'|'fond'|'couleur'|'duree'>;
const cle=['admin','banderole'] as const;
async function lire(){const {data,error}=await supabase.from('banderole').select('texte_fr,texte_nl,texte_en,fond,couleur,duree').eq('id',true).single();if(error)throw error;return data;}
export function ReglageBanderole(){
 useLanguePanel();const q=useQuery({queryKey:cle,queryFn:lire,refetchOnWindowFocus:false});
 return <details className="rounded-3xl border border-border bg-card"><summary className="min-h-14 cursor-pointer px-5 py-4 text-lg font-semibold">{traduirePanel("Banderole")}</summary><div className="space-y-4 px-4 pb-5 sm:px-5">{q.isPending?<p role="status">{traduirePanel("Chargement…")}</p>:q.isError?<p role="alert">{traduirePanel("La banderole ne peut pas être chargée.")}</p>:<EditionBanderole key={JSON.stringify(q.data)} initial={q.data}/>}</div></details>;
}
function EditionBanderole({initial}:{initial:Valeurs}){
 const {nl}=useLanguePanel();const qc=useQueryClient();const [d,setD]=useState(initial),[langue,setLangue]=useState<'fr'|'nl'|'en'>('fr'),[message,setMessage]=useState('');
 const sauver=useMutation({mutationFn:async()=>{const {data,error}=await supabase.from('banderole').update(d).eq('id',true).select('texte_fr,texte_nl,texte_en,fond,couleur,duree').single();if(error)throw error;return data;},onSuccess:async data=>{qc.setQueryData(cle,data);await qc.invalidateQueries({queryKey:['site']});toast.success(traduirePanel("Banderole enregistrée."));},onError:()=>setMessage(traduirePanel("Vérifie les textes, couleurs et vitesse. L’enregistrement est réservé à l’admin."))});
 const texte=(langue==='nl'?d.texte_nl:langue==='en'?d.texte_en:d.texte_fr).trim()||d.texte_fr;
 return <div className="space-y-4" onKeyDown={e=>{if(e.key==='Enter'&&e.target instanceof HTMLInputElement)e.preventDefault();}}>
 <div className="flex gap-2">{(['fr','nl','en'] as const).map(l=><Button key={l} type="button" variant={langue===l?'default':'outline'} className="h-11 rounded-full" onClick={()=>setLangue(l)}>{l.toUpperCase()}</Button>)}</div>
 <div className="mx-auto w-full max-w-[375px] overflow-hidden"><Banderole texte={texte} fond={d.fond} couleur={d.couleur} duree={d.duree}/></div>
 <p className="text-sm text-muted-foreground">{traduirePanel("Mets | entre deux phrases")}</p>
 {(['fr','nl','en'] as const).map(l=><label key={l} className="block space-y-1"><span>{traduirePanel("Texte")} {l.toUpperCase()}</span><textarea className="min-h-24 w-full rounded-2xl border border-input bg-transparent p-3 text-base" maxLength={600} value={d[`texte_${l}`]} onChange={e=>setD(v=>({...v,[`texte_${l}`]:e.target.value}))}/></label>)}
 {(['fond','couleur'] as const).map(k=><label key={k} className="flex min-h-12 items-center justify-between gap-3"><span>{k==='fond'?(traduirePanel("Fond")):(traduirePanel("Couleur du texte"))}</span><Input type="color" className="h-12 w-20 rounded-xl p-1" value={d[k]} onChange={e=>setD(v=>({...v,[k]:e.target.value}))}/></label>)}
 <label className="block space-y-2"><span>{traduirePanel("Vitesse")}</span><input type="range" min={40} max={150} step={1} value={190-d.duree} className="min-h-11 w-full" onChange={e=>setD(v=>({...v,duree:190-Number(e.target.value)}))}/><span className="flex justify-between text-sm"><span>{traduirePanel("Lent")}</span><span>{traduirePanel("Rapide")}</span></span></label>
 {message&&<p role="alert">{traduirePanel(message)}</p>}<Button type="button" className="min-h-12 h-auto w-full rounded-full whitespace-normal break-words" disabled={sauver.isPending||JSON.stringify(d)===JSON.stringify(initial)} onClick={()=>{setMessage('');sauver.mutate();}}>{sauver.isPending?(traduirePanel("Enregistrement…")):(traduirePanel("Enregistrer"))}</Button>
 </div>;
}
