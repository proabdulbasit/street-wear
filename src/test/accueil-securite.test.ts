// @vitest-environment node
import { readFileSync } from "node:fs";
import { it, expect } from "vitest";
const env=Object.fromEntries(readFileSync('.env','utf8').split('\n').flatMap(l=>{const m=l.match(/^([A-Z_]+)="?([^"]*)"?$/);return m?.[1]&&m[2]?[[m[1],m[2]]]:[];}));
it('un visiteur ne peut pas enregistrer ni modifier directement l’accueil',async()=>{
 const base=env['VITE_SUPABASE_URL'],cle=env['VITE_SUPABASE_PUBLISHABLE_KEY'];
 if(!base||!cle)throw new Error('Configuration du test absente.');
 const r=await fetch(base+'/rest/v1/rpc/accueil_enregistrer',{method:'POST',headers:{apikey:cle,'Content-Type':'application/json'},body:JSON.stringify({p_admin:null,p_bulles:[],p_packs:[],p_supprimees:[]})});expect([401,403,404]).toContain(r.status);
 const t=await fetch(base+'/rest/v1/bulles?id=eq.00000000-0000-4000-8000-000000000099',{method:'PATCH',headers:{apikey:cle,'Content-Type':'application/json'},body:JSON.stringify({reglages_visuels:{filtre:100}})});expect([401,403]).toContain(t.status);
});
