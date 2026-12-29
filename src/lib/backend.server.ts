// Accès au backend depuis le serveur. Les clés sont lues dans les variables du serveur,
// à chaque appel, et ne sont jamais renvoyées ni écrites dans les journaux.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

function variable(nom: string): string {
  const valeur = process.env[nom];
  if (!valeur) throw new Error(`Variable du serveur absente : ${nom}`);
  return valeur;
}

// Les clés au nouveau format ne sont pas des jetons : elles voyagent seulement dans « apikey ».
function requetes(cle: string): typeof fetch {
  return (entree, init) => {
    const entetes = new Headers(init?.headers);
    if (cle.startsWith("sb_") && entetes.get("Authorization") === `Bearer ${cle}`) {
      entetes.delete("Authorization");
    }
    entetes.set("apikey", cle);
    return fetch(entree, { ...init, headers: entetes });
  };
}

const sansSession = { storage: undefined, persistSession: false, autoRefreshToken: false } as const;

/** Client à tous les droits : réservé au serveur, pour le travail que les droits publics refusent. */
export function clientServeur(): SupabaseClient<Database> {
  const cle = variable("SUPABASE_SERVICE_ROLE_KEY");
  return createClient<Database>(variable("SUPABASE_URL"), cle, {
    auth: sansSession,
    global: { fetch: requetes(cle) },
  });
}

/** Client limité aux droits d'une personne connectée, à partir de son jeton. */
export function clientDeLaPersonne(jeton: string): SupabaseClient<Database> {
  const cle = variable("SUPABASE_PUBLISHABLE_KEY");
  return createClient<Database>(variable("SUPABASE_URL"), cle, {
    auth: sansSession,
    global: { fetch: requetes(cle), headers: { Authorization: `Bearer ${jeton}` } },
  });
}

/**
 * L'identifiant du compte, seulement si le jeton est valide pour le service de connexion ET si ce compte
 * est dans `admins` ; sinon null. Une coupure (service ou base injoignable) lève une erreur. La lecture de `admins` se fait avec les droits de la personne :
 * un non-admin n'y voit aucune ligne.
 */
export async function idAdmin(jeton: string): Promise<string | null> {
  if (jeton.split(".").length !== 3) return null;
  const client = clientDeLaPersonne(jeton);
  const { data, error } = await client.auth.getUser(jeton);
  if (error) {
    // Jeton refusé (4xx) : pas admin. Autre échec : coupure, à ne pas confondre avec un refus.
    const statut = error.status;
    if (typeof statut === "number" && statut >= 400 && statut < 500) return null;
    throw new Error("Vérification du compte impossible");
  }
  if (!data.user) return null;
  const ligne = await client.from("admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (ligne.error) throw new Error("Vérification du compte impossible");
  return ligne.data !== null ? data.user.id : null;
}

export async function estAdmin(jeton: string): Promise<boolean> {
  return (await idAdmin(jeton)) !== null;
}
