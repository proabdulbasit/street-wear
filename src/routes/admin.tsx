import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

// Le panel est chargé à part : son code et le client du backend n'entrent pas dans les pages client.
import { MANIFEST_PANEL, NOM_PANEL } from "@/lib/marque";

const Panel = lazy(() => import("@/components/admin/Panel"));

export const ONGLETS = ["commandes", "produits", "accueil", "reglages"] as const;
export type Onglet = (typeof ONGLETS)[number];

type RechercheAdmin = {
  onglet?: Onglet;
  produit?: string;
  cat?: string;
  epuises?: boolean;
  bientot?: boolean;
  caches?: boolean;
  identites?:boolean;
  q?: string;
  pack?: string;
  bulle?: string;
  commande?: string;
  filtre?: "validees" | "livrees" | "annulees";
  modifier?: boolean;
  traduction?: "nl"|"en";
};

export const Route = createFileRoute("/admin")({
  validateSearch: (s: Record<string, unknown>): RechercheAdmin => {
    const resultat: RechercheAdmin = {};
    const onglet = s["onglet"];
    if (typeof onglet === "string" && (ONGLETS as readonly string[]).includes(onglet)) {
      resultat.onglet = onglet as Onglet;
    }
    const produit = s["produit"];
    if (typeof produit === "string" && /^(nouveau|[0-9a-f-]{36})$/.test(produit)) {
      resultat.produit = produit;
    }
    const cat = s["cat"];
    if (typeof cat === "string" && /^[0-9a-f-]{36}$/.test(cat)) resultat.cat = cat;
    if (s["epuises"] === true || s["epuises"] === "true") resultat.epuises = true;
    if (s["bientot"] === true || s["bientot"] === "true") resultat.bientot = true;
    if(s["identites"]===true||s["identites"]==="true")resultat.identites=true;
    if (s["caches"] === true || s["caches"] === "true") resultat.caches = true;
    const pack = s["pack"];
    if (typeof pack === "string" && /^(nouveau|[0-9a-f-]{36})$/.test(pack)) resultat.pack = pack;
    const bulle = s["bulle"];
    if (typeof bulle === "string" && /^(nouvelle|[0-9a-f-]{36})$/.test(bulle)) resultat.bulle = bulle;
    const commande = s["commande"];
    if (typeof commande === "string" && /^[0-9a-f-]{36}$/.test(commande)) resultat.commande = commande;
    const filtre = s["filtre"];
    if (filtre === "validees" || filtre === "livrees" || filtre === "annulees") resultat.filtre = filtre;
    if (s["modifier"] === true || s["modifier"] === "true") resultat.modifier = true;
    if(s["traduction"]==="nl"||s["traduction"]==="en")resultat.traduction=s["traduction"];
    const q = s["q"];
    if (typeof q === "string" && q.trim() !== "") resultat.q = q.slice(0, 60);
    return resultat;
  },
  head: () => ({
    meta: [
      { title: NOM_PANEL },
      { name: "description", content: "Gestion du catalogue." },
      { property: "og:title", content: NOM_PANEL },
      { property: "og:description", content: "Gestion du catalogue." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "theme-color", content: "#0c0c0d" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: NOM_PANEL },
    ],
    links: [
      MANIFEST_PANEL,
    ],
  }),
  component: PageAdmin,
});

function Attente() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background" role="status">
      <span className="text-base text-muted-foreground">Chargement…</span>
    </div>
  );
}

function PageAdmin() {
  return (
    <ClientOnly fallback={<Attente />}>
      <Suspense fallback={<Attente />}>
        <Panel />
      </Suspense>
    </ClientOnly>
  );
}
