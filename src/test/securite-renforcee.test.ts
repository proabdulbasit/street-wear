// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const env = Object.fromEntries(readFileSync('.env','utf8').split('\n').flatMap(l => {
  const m=l.match(/^([A-Z_]+)="?([^"]*)"?$/);
  return m?.[1] && m[2] ? [[m[1],m[2]]] : [];
}));
const base=env['VITE_SUPABASE_URL'];
const cle=env['VITE_SUPABASE_PUBLISHABLE_KEY'];
const tables=['admins','apparence','banderole','bulle_photos','bulles','categories','codes_promo','commande_articles','commandes','compteur_commandes','compteurs_reference','essais_code','marques','pack_lignes','packs','produit_photos','produit_stocks','produits','reglages','textes','villes_retrait','visiteurs_en_ligne'];
const temoin='00000000-0000-4000-8000-ffffffffffff';

async function requete(chemin:string,init:RequestInit={}) {
  if(!base||!cle)throw Error('Configuration de test absente');
  return fetch(base+chemin,{...init,headers:{apikey:cle,'Content-Type':'application/json',...init.headers}});
}

describe('accès direct visiteur, sans cibler les vraies données',()=>{
  it.each(tables)('contrôle la lecture et refuse la création dans %s',async table=>{
    const lecture=await requete(`/rest/v1/${table}?select=*`);
    if(table==='marques'){
      expect(lecture.status).toBe(200);
      expect(Array.isArray(await lecture.json())).toBe(true);
    }else expect([401,403]).toContain(lecture.status);
    const creation=await requete(`/rest/v1/${table}`,{method:'POST',body:JSON.stringify(table==='admins'?{user_id:temoin}:table==='marques'?{id:temoin,nom:'audit-securite-temporaire'}:{})});
    expect([401,403]).toContain(creation.status);
  });
  it.each(tables)('refuse modification et suppression dans %s sur sélection vide',async table=>{
    // limit=0 n'est pas un garde d'écriture. La condition contradictoire l'est.
    const colonne=table==='admins'?'user_id':table==='textes'?'cle':table==='compteurs_reference'?'prefixe':table==='visiteurs_en_ligne'?'visite_id':'id';
    const chemin=`/rest/v1/${table}?and=(${colonne}.is.null,${colonne}.not.is.null)`;
    const changement=['compteur_commandes','essais_code'].includes(table)?{origine:'audit-securite'}:{[colonne]:['apparence','banderole','reglages'].includes(table)?true:temoin};
    const patch=await requete(chemin,{method:'PATCH',body:JSON.stringify(changement)});
    expect([401,403]).toContain(patch.status);
    const suppression=await requete(chemin,{method:'DELETE'});
    expect([401,403]).toContain(suppression.status);
  });
  it.each(['photos','originaux'])('refuse envoi et suppression dans %s',async espace=>{
    const fichier=`audit-securite-${temoin}.webp`;
    const envoi=await requete(`/storage/v1/object/${espace}/${fichier}`,{method:'POST',headers:{'Content-Type':'image/webp'},body:'test'});
    expect(envoi.ok).toBe(false);
    const suppression=await requete(`/storage/v1/object/${espace}`,{method:'DELETE',body:JSON.stringify({prefixes:[fichier]})});
    // Le stockage peut répondre 200 [] : aucun fichier supprimé sous RLS.
    const contenu:unknown=await suppression.json();
    expect(!suppression.ok || (Array.isArray(contenu)&&contenu.length===0)).toBe(true);
  });
  it('les inscriptions email et anonymes restent désactivées',async()=>{
    const reponse=await requete('/auth/v1/settings');
    expect(reponse.ok).toBe(true);
    const reglages=await reponse.json();
    expect(reglages.disable_signup).toBe(true);
    expect(reglages.external.anonymous_users).toBe(false);
  });
});