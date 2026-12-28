// Client du backend pour le panel /admin uniquement. Les pages client ne l'importent jamais :
// elles passent par les fonctions du serveur.
// La session est gardée dans le stockage normal du navigateur.
import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

const adresse = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
const clePublique = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;

if (!adresse || !clePublique) {
  throw new Error("Configuration du backend absente : VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY.");
}

export const supabase = createClient<Database>(adresse, clePublique, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: "panel-session" },
});
