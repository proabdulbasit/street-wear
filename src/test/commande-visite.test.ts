import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.resetModules();
});

describe("clé unique de commande", () => {
  it("les mêmes articles et champs renvoyés après une erreur gardent la même clé", async () => {
    const { cleDeCommande } = await import("@/components/site/panier-appareil");
    const contenu = JSON.stringify({ lignes: ["SA-001"], prenom: "Sarah", mode: "retrait" });
    const cle = cleDeCommande(contenu);
    expect(cleDeCommande(contenu)).toBe(cle);
    expect(cle).toMatch(/^[0-9a-f-]{36}$/);
    expect(localStorage.length).toBe(0);
  });

  it("la clé est conservée si le client recharge la page après une connexion coupée", async () => {
    const premier = await import("@/components/site/panier-appareil");
    const cle = premier.cleDeCommande("même commande");
    vi.resetModules();
    const apresRechargement = await import("@/components/site/panier-appareil");
    expect(apresRechargement.cleDeCommande("même commande")).toBe(cle);
  });

  it("une commande différente reçoit une autre clé", async () => {
    const { cleDeCommande } = await import("@/components/site/panier-appareil");
    const cle = cleDeCommande("première commande");
    expect(cleDeCommande("autre commande")).not.toBe(cle);
  });
});

describe("confirmation pendant la visite", () => {
  it("le récapitulatif est retrouvé après rechargement, jamais dans le stockage permanent", async () => {
    const premier = await import("@/components/site/panier-appareil");
    const commande = {
      cle: premier.cleDeCommande("commande"),
      recap: {
        numero: 1042,
        langue: "en" as const,
        mode: "livraison" as const,
        ville: null,
        lignes: [],
        packs: [],
        code: null,
        totalCentimes: 11500,
      },
    };
    premier.garderConfirmation(commande);
    vi.resetModules();
    const suivant = await import("@/components/site/panier-appareil");
    expect(suivant.confirmationActuelle()).toEqual(commande);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.getItem("envoi")).toBeNull();
  });
});
