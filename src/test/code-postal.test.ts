import { expect, it } from "vitest";
import { codePostalBelge, messageCommande } from "@/lib/commande";
it.each(['1000','9999'])('accepte %s',p=>expect(codePostalBelge.safeParse(p).success).toBe(true));
it.each(['123','','0999','10000','abcd'])('refuse %s',p=>expect(codePostalBelge.safeParse(p).success).toBe(false));
it('message postal uniquement en livraison',()=>{const base={langue:'fr' as const,numero:'1',prenom:'Essai',ville:null,lignes:[],packs:[],code:null,totalCentimes:0,precision:'',fin:'',codePostal:'1000'};expect(messageCommande({...base,mode:'livraison'})).toContain('1000');expect(messageCommande({...base,mode:'retrait'})).not.toContain('1000');});
