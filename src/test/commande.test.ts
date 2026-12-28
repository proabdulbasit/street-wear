import { describe, expect, it } from "vitest";

import {
  lienWhatsapp,
  messageCommande,
  nettoyerTexteClient,
  normaliserNumeroWhatsapp,
  prixDuMessage,
  type DonneesMessage,
} from "@/lib/commande";

describe("numéro WhatsApp", () => {
  it("un numéro belge commençant par 0 passe au format international", () => {
    expect(normaliserNumeroWhatsapp("0470 00 00 00")).toBe("32470000000");
  });
  it("accepte les espaces, le + et le 00", () => {
    expect(normaliserNumeroWhatsapp("+32 470 00 00 00")).toBe("32470000000");
    expect(normaliserNumeroWhatsapp("0032 470 00 00 00")).toBe("32470000000");
    expect(normaliserNumeroWhatsapp("+32 (0)470/00.00.00")).toBe("32470000000");
    expect(normaliserNumeroWhatsapp("+33 6 12 34 56 78")).toBe("33612345678");
    expect(normaliserNumeroWhatsapp("02 123 45 67")).toBe("3221234567");
  });
  it("vide reste vide", () => {
    expect(normaliserNumeroWhatsapp("   ")).toBe("");
  });
  it.each([
    "abc",
    "0470 00 00 0",
    "0470 00 00 000",
    "02 123 45 6",
    "0470",
    "0470 00 00 00 00 00 00 00 00",
    "+0470000000",
    "04 70 00 00 0a",
    "32 470 00",
  ])("refuse le format invalide « %s »", (saisie) => {
    expect(normaliserNumeroWhatsapp(saisie)).toBeNull();
  });
});

const commande: DonneesMessage = {
  langue: "fr",
  numero: "1042",
  prenom: "Sarah",
  mode: "retrait",
  ville: "Anvers",
  lignes: [
    { quantite: 1, nom: "Paire noire", taille: "41", prixCentimes: 5000, reference: "CH-012" },
    { quantite: 1, nom: "Sac beige", taille: null, prixCentimes: 4000, reference: "SA-004" },
    { quantite: 1, nom: "Tracksuit bleu", taille: "M", prixCentimes: 6000, reference: "VE-018" },
  ],
  packs: [{ nom: "PACK FOLIE", fois: 1, remiseCentimes: 3000 }],
  code: { code: "MERCI5", remiseCentimes: 500 },
  totalCentimes: 11500,
  precision: "dispo après 18h",
  fin: "",
};

describe("message WhatsApp", () => {
  it("français : le format exact demandé", () => {
    expect(messageCommande(commande)).toBe(
      [
        "*COMMANDE #1042*",
        "Sarah · *Retrait Anvers*",
        "",
        "*1x* Paire noire · *41* · 50 €",
        "     CH-012",
        "*1x* Sac beige · 40 €",
        "     SA-004",
        "*1x* Tracksuit bleu · *M* · 60 €",
        "     VE-018",
        "",
        "PACK FOLIE : -30 €",
        "Code MERCI5 : -5 €",
        "*TOTAL : 115 € cash*",
        "",
        "Précision : dispo après 18h",
      ].join("\n"),
    );
  });

  it("néerlandais : même structure", () => {
    const texte = messageCommande({ ...commande, langue: "nl", ville: "Antwerpen" });
    expect(texte.split("\n")).toEqual([
      "*BESTELLING #1042*",
      "Sarah · *Afhalen Antwerpen*",
      "",
      "*1x* Paire noire · *41* · € 50",
      "     CH-012",
      "*1x* Sac beige · € 40",
      "     SA-004",
      "*1x* Tracksuit bleu · *M* · € 60",
      "     VE-018",
      "",
      "PACK FOLIE: -€ 30",
      "Code MERCI5: -€ 5",
      "*TOTAAL: € 115 cash*",
      "",
      "Opmerking: dispo après 18h",
    ]);
  });

  it("anglais, en livraison : la ligne de livraison suit le total", () => {
    const texte = messageCommande({ ...commande, langue: "en", mode: "livraison", ville: null });
    expect(texte.split("\n")).toEqual([
      "*ORDER #1042*",
      "Sarah · *Delivery*",
      "",
      "*1x* Paire noire · *41* · €50",
      "     CH-012",
      "*1x* Sac beige · €40",
      "     SA-004",
      "*1x* Tracksuit bleu · *M* · €60",
      "     VE-018",
      "",
      "PACK FOLIE: -€30",
      "Code MERCI5: -€5",
      "*TOTAL: €115 cash*",
      "+ delivery to be arranged",
      "",
      "Note: dispo après 18h",
    ]);
    expect(messageCommande({ ...commande, mode: "livraison", ville: null })).toContain(
      "Sarah · *Livraison*\n",
    );
    expect(messageCommande({ ...commande, mode: "livraison", ville: null })).toContain(
      "*TOTAL : 115 € cash*\n+ livraison à convenir",
    );
    expect(
      messageCommande({ ...commande, langue: "nl", mode: "livraison", ville: null }),
    ).toContain("Sarah · *Levering*\n");
    expect(
      messageCommande({ ...commande, langue: "nl", mode: "livraison", ville: null }),
    ).toContain("+ levering af te spreken");
  });

  it("sans pack, sans code et sans précision : aucune ligne vide en trop", () => {
    const texte = messageCommande({
      ...commande,
      packs: [],
      code: null,
      precision: "  ",
      totalCentimes: 15000,
    });
    expect(texte.endsWith("     VE-018\n\n*TOTAL : 150 € cash*")).toBe(true);
  });

  it("la phrase de fin du panel arrive en dernière ligne, sans être changée", () => {
    const texte = messageCommande({ ...commande, langue: "en", fin: "Merci et à bientôt !" });
    expect(texte.split("\n").at(-1)).toBe("Merci et à bientôt !");
  });

  it("retire les caractères de mise en forme et les retours à la ligne écrits par le client", () => {
    const texte = messageCommande({
      ...commande,
      prenom: "*Sa_rah*\n~x~",
      precision: "ligne 1\nligne *2*",
    });
    expect(texte).toContain("Sarah x · *Retrait Anvers*");
    expect(texte).toContain("Précision : ligne 1 ligne 2");
    expect(nettoyerTexteClient("  a\r\n\tb  ", 10)).toBe("a b");
    expect(nettoyerTexteClient("abcdefghij", 4)).toBe("abcd");
  });

  it("une quantité de 2 affiche le prix de la ligne, et les centimes s'écrivent selon la langue", () => {
    const ligne = {
      quantite: 2,
      nom: "Paire",
      taille: "40",
      prixCentimes: 11980,
      reference: "CH-001",
    };
    expect(messageCommande({ ...commande, lignes: [ligne] })).toContain(
      "*2x* Paire · *40* · 119,80 €",
    );
    expect(prixDuMessage(11980, "nl")).toBe("€ 119,80");
    expect(prixDuMessage(11980, "en")).toBe("€119.80");
  });

  it("le lien ouvre le numéro avec le message encodé", () => {
    expect(lienWhatsapp("32470000000", "*A* b\nc & d")).toBe(
      "https://wa.me/32470000000?text=*A*%20b%0Ac%20%26%20d",
    );
  });
});
