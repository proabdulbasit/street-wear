// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Appelle directement la base comme un visiteur non connecté (clé publique seulement).
const env = Object.fromEntries(
  readFileSync(".env", "utf8")
    .split("\n")
    .map((ligne) => ligne.match(/^([A-Z_]+)="?([^"]*)"?$/))
    .filter((m): m is RegExpMatchArray => m !== null)
    .map((m) => [m[1], m[2]]),
) as Record<string, string>;
const base = env["VITE_SUPABASE_URL"] ?? "";
const cle = env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? "";

async function visiteur(chemin: string, init: RequestInit = {}) {
  const reponse = await fetch(`${base}/rest/v1/${chemin}`, {
    ...init,
    headers: { apikey: cle, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  const corps: unknown = await reponse.json().catch(() => null);
  return { statut: reponse.status, corps };
}

describe("un visiteur non connecté", () => {
  it.each([
    "commandes",
    "commande_articles",
    "codes_promo",
    "admins",
    "reglages",
    "produit_stocks",
    "essais_code",
    "compteur_commandes",
    "visiteurs_en_ligne",
  ])("ne lit pas la table %s", async (table) => {
    const { statut, corps } = await visiteur(`${table}?select=*`);
    expect([401, 403]).toContain(statut);
    expect(Array.isArray(corps)).toBe(false);
  });

  it("ne peut pas créer de commande directement", async () => {
    const { statut } = await visiteur("commandes", {
      method: "POST",
      body: JSON.stringify({
        cle_unique: "test-visiteur-0001",
        prenom: "Test",
        telephone: "0000000000",
        mode: "retrait",
        sous_total: 0,
        total: 0,
      }),
    });
    expect([401, 403]).toContain(statut);
  });

  it("ne peut ni modifier ni supprimer un produit", async () => {
    const modif = await visiteur("produits?reference=eq.CH-001", {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ prix_centimes: 1 }),
    });
    expect([401, 403]).toContain(modif.statut);
    const suppr = await visiteur("produits?reference=eq.CH-001", { method: "DELETE" });
    expect([401, 403]).toContain(suppr.statut);
  });

  // Le site passe par son serveur : la clé publique ne lit plus aucune table du catalogue.
  it.each([
    "produits",
    "produit_photos",
    "categories",
    "textes",
    "apparence",
    "packs",
    "pack_lignes",
    "bulles",
    "bulle_photos",
    "villes_retrait",
    "produits_admin",
  ])("ne lit pas directement la table %s", async (table) => {
    const { statut, corps } = await visiteur(`${table}?select=*`);
    expect([401, 403]).toContain(statut);
    expect(Array.isArray(corps)).toBe(false);
  });

  it.each([
    "stocks_publics",
    "fermeture_publique",
    "catalogue_public",
    "fiche_publique",
    "articles_publics",
    "essai_code_promo",
    "creer_commande",
    "est_admin",
    "boutique_est_ouverte",
  ])(
    "ne peut pas appeler directement la fonction %s",
    async (fonction) => {
      const corps =
        fonction === "fiche_publique"
          ? { p_reference: "CH-001" }
          : fonction === "articles_publics"
            ? { p_produits: ["00000000-0000-4000-8000-000000000101"] }
            : fonction === "essai_code_promo"
              ? { p_origine: "visiteur-essai", p_code: "ESSAI" }
              : fonction === "creer_commande"
                ? { p_cle: "00000000-0000-4000-8000-000000000999", p_origine: "visiteur", p_commande: {}, p_articles: [], p_message: "" }
                : {};
      const { statut } = await visiteur(`rpc/${fonction}`, { method: "POST", body: JSON.stringify(corps) });
      expect([401, 403, 404]).toContain(statut);
    },
  );

  it("ne peut pas s'ajouter à la liste des admins", async () => {
    const { statut } = await visiteur("admins", {
      method: "POST",
      body: JSON.stringify({ user_id: "00000000-0000-4000-8000-00000000dead" }),
    });
    expect([401, 403]).toContain(statut);
  });

  it("ne peut ni lire ni lister ni envoyer de fichier dans l'espace photos", async () => {
    const en_tetes = { apikey: cle, "Content-Type": "application/json" };
    const liste = await fetch(`${base}/storage/v1/object/list/photos`, {
      method: "POST",
      headers: en_tetes,
      body: JSON.stringify({ prefix: "" }),
    });
    const fichiers: unknown = await liste.json().catch(() => null);
    expect(Array.isArray(fichiers) && fichiers.length > 0).toBe(false);
    const envoi = await fetch(`${base}/storage/v1/object/photos/essai_600.webp`, {
      method: "POST",
      headers: { apikey: cle, "Content-Type": "image/webp" },
      body: "abc",
    });
    expect(envoi.ok).toBe(false);
    const publique = await fetch(`${base}/storage/v1/object/public/photos/essai_600.webp`);
    expect(publique.ok).toBe(false);
  });
});

describe("un visiteur non connecté et les commandes du panel", () => {
  const admin = "f68ba7e0-0b53-45ae-a0e3-bf86e1a5e111";
  const commande = "00000000-0000-4000-8000-0000000000aa";

  it.each([
    ["commande_statut", { p_admin: admin, p_id: commande, p_action: "valider" }],
    ["commande_modifier", { p_admin: admin, p_id: commande, p_version: 1, p_articles: [], p_calcul: {} }],
    ["commandes_supprimer", { p_admin: admin, p_ids: [commande] }],
  ])("ne peut pas appeler la fonction %s, même avec l'identifiant d'un admin", async (nom, corps) => {
    const { statut } = await visiteur(`rpc/${nom}`, { method: "POST", body: JSON.stringify(corps) });
    expect([401, 403, 404]).toContain(statut);
  });

  it("ne peut ni changer le statut d'une commande ni la supprimer directement", async () => {
    const modif = await visiteur("commandes?statut=eq.a_valider", {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ statut: "validee" }),
    });
    expect([401, 403]).toContain(modif.statut);
    const suppression = await visiteur("commandes?statut=eq.a_valider", {
      method: "DELETE",
      headers: { Prefer: "return=representation" },
    });
    expect([401, 403]).toContain(suppression.statut);
    const articles = await visiteur("commande_articles?quantite=gte.1", {
      method: "DELETE",
      headers: { Prefer: "return=representation" },
    });
    expect([401, 403]).toContain(articles.statut);
  });
});

describe("un visiteur non connecté, les produits et le stock du panel", () => {
  const admin = "f68ba7e0-0b53-45ae-a0e3-bf86e1a5e111";
  const produit = "00000000-0000-4000-8000-0000000000bb";

  it.each([
    ["stock_enregistrer", { p_admin: admin, p_produit: produit, p_lignes: [] }],
    [
      "produit_enregistrer",
      { p_admin: admin, p_id: produit, p_champs: {}, p_photos: [], p_stocks: [], p_retirer_tailles: false },
    ],
    ["produits_lot", { p_admin: admin, p_action: "cacher", p_lignes: [{ id: produit }] }],
    ["produit_supprimer", { p_admin: admin, p_id: produit }],
    ["produits_compteurs", {}],
  ])("ne peut pas appeler la fonction %s, même avec l'identifiant d'un admin", async (nom, corps) => {
    const { statut } = await visiteur(`rpc/${nom}`, { method: "POST", body: JSON.stringify(corps) });
    expect([401, 403, 404]).toContain(statut);
  });

  it("ne peut ni écrire le stock ni les photos d'un produit directement", async () => {
    const stock = await visiteur("produit_stocks?quantite=gte.0", {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ quantite: 99 }),
    });
    expect([401, 403]).toContain(stock.statut);
    const photos = await visiteur("produit_photos?ordre=gte.0", {
      method: "DELETE",
      headers: { Prefer: "return=representation" },
    });
    expect([401, 403]).toContain(photos.statut);
  });

  it("ne peut ni lire ni lister ni envoyer de fichier dans l'espace des photos d'origine", async () => {
    const liste = await fetch(`${base}/storage/v1/object/list/originaux`, {
      method: "POST",
      headers: { apikey: cle, "Content-Type": "application/json" },
      body: JSON.stringify({ prefix: "" }),
    });
    const fichiers: unknown = await liste.json().catch(() => null);
    expect(Array.isArray(fichiers) && fichiers.length > 0).toBe(false);
    const envoi = await fetch(`${base}/storage/v1/object/originaux/essai.jpg`, {
      method: "POST",
      headers: { apikey: cle, "Content-Type": "image/jpeg" },
      body: "abc",
    });
    expect(envoi.ok).toBe(false);
    const publique = await fetch(`${base}/storage/v1/object/public/originaux/essai.jpg`);
    expect(publique.ok).toBe(false);
  });
});

describe("réglages réservés au panel",()=>{it.each([["reglages_lire",{}],["reglages_enregistrer",{p_actions:[]}]])("un visiteur ne peut pas appeler %s",async(nom,body)=>{const {statut}=await visiteur(`rpc/${nom}`,{method:"POST",body:JSON.stringify(body)});expect([401,403,404]).toContain(statut);});});

it("un visiteur ne peut pas appeler directement le compteur privé",async()=>{const {statut}=await visiteur("rpc/visiteurs_compter",{method:"POST",body:JSON.stringify({p_admin:"f68ba7e0-0b53-45ae-a0e3-bf86e1a5e111"})});expect([401,403,404]).toContain(statut);});
