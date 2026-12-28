import { createMiddleware } from "@tanstack/react-start";

// Attache le jeton de connexion du propriétaire aux fonctions serveur du panel.
// Le client du backend est chargé à la demande : il n'entre jamais dans les pages client.
export const jetonAdmin = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const { supabase } = await import("@/lib/backend-panel");
  const { data } = await supabase.auth.getSession();
  const jeton = data.session?.access_token;
  return next({ headers: jeton ? { Authorization: `Bearer ${jeton}` } : {} });
});
