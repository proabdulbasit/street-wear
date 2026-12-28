import { supabase } from '@/lib/backend-panel';
import { donneesReglages,type ActionReglage } from '@/lib/reglages';
import type { Json } from '@/integrations/supabase/types';
export async function lireTousReglages(){const {data,error}=await supabase.rpc('reglages_lire');if(error)throw new Error('Les réglages ne sont pas accessibles.');return donneesReglages.parse(data);}
export async function sauverTousReglages(actions:ActionReglage[]){const {data,error}=await supabase.rpc('reglages_enregistrer',{p_actions:actions as unknown as Json});if(error)throw new Error(error.code==='23503'?'Cet élément est encore utilisé par un article.':error.code==='23505'?'Ce nom existe déjà.':error.message);return donneesReglages.parse(data);}
