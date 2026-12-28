import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";

import { jetonAdmin } from "@/lib/admin-jeton";

// Vérification côté serveur : le jeton est contrôlé par le service de connexion,
// puis la base dit si ce compte est admin.
export const verifierAdmin = createServerFn({ method: "GET" })
  .middleware([jetonAdmin])
  .handler(async () => {
    const entete = getRequestHeader("authorization") ?? "";
    const jeton = entete.startsWith("Bearer ") ? entete.slice(7).trim() : "";
    if (!jeton) return { admin: false };
    const { estAdmin } = await import("@/lib/backend.server");
    return { admin: await estAdmin(jeton) };
  });
