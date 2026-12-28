import {nomCategorie} from "./langue-panel";
import {useLanguePanel} from "./langue-panel";
import {a as traduirePanel} from "./langue-panel";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp } from "lucide-react";
import { toast } from "sonner";
import { chargerCategories } from "./donnees";
import { supabase } from "@/lib/backend-panel";
export function OrdreCategories(){
useLanguePanel();

 const client=useQueryClient();const lecture=useQuery({queryKey:['admin','categories'],queryFn:chargerCategories});
 const ordre=useMutation({mutationFn:async(ids:string[])=>{const {error}=await supabase.rpc('categories_ordonner',{p_ids:ids});if(error)throw new Error(traduirePanel('Ordre non enregistré.'));},onSuccess:async()=>{await client.invalidateQueries({queryKey:['admin','categories']});toast.success(traduirePanel('Ordre enregistré.'));},onError:e=>toast.error(e.message)});
 const deplacer=(i:number,d:number)=>{const ids=(lecture.data??[]).map(c=>c.id),j=i+d;if(j<0||j>=ids.length)return;const a=ids[i],b=ids[j];if(!a||!b)return;ids[i]=b;ids[j]=a;ordre.mutate(ids);};
 return <section className="rounded-3xl bg-card p-4"><h2 className="text-lg font-semibold">{traduirePanel("Ordre des catégories")}</h2><ul>{(lecture.data??[]).map((c,i)=><li key={c.id} className="flex items-center justify-between gap-2 py-2"><span>{nomCategorie(c)}</span><div className="flex"><button type="button" className="grid size-11 place-items-center" aria-label={traduirePanel(`Monter ${nomCategorie(c)}`)} disabled={i===0||ordre.isPending} onClick={()=>deplacer(i,-1)}><ArrowUp/></button><button type="button" className="grid size-11 place-items-center" aria-label={traduirePanel(`Descendre ${nomCategorie(c)}`)} disabled={i===(lecture.data?.length??0)-1||ordre.isPending} onClick={()=>deplacer(i,1)}><ArrowDown/></button></div></li>)}</ul></section>;
}
