// Prix en centimes entiers. Moteur partagé par le serveur et le panier.
export type Unite = { id: string; categorieId: string; prix: number; photo: string };
export type EnStock = Unite & { quantite: number };
export type LignePromo = { categorieId: string; quantite: number; produits?: string[]; restreint?: boolean };
export type Pack = { id: string; nom: string; prix: number; lignes: LignePromo[] };

/** Une ligne sans liste est ouverte à toute la catégorie ; une ligne limitée reste limitée même si sa liste devient vide. */
export function ligneRestreinte(ligne: { produits?: readonly string[]; restreint?: boolean }): boolean {
  return ligne.restreint ?? ((ligne.produits?.length ?? 0) > 0);
}

function convient(unite: Unite, ligne: LignePromo): boolean {
  return unite.categorieId === ligne.categorieId && (!ligneRestreinte(ligne) || (ligne.produits ?? []).includes(unite.id));
}
export type Case = { categorieId: string; unite: Unite | null; photo: string };
export type Promo = { pack: Pack; fois: number; remise: number; cases: Case[]; visible: boolean };

const somme = (l: Unite[]) => l.reduce((s, u) => s + u.prix, 0);

// unites : une entrée par pièce du panier (quantité 2 = 2 entrées)
// stock : articles visibles, quantite = stock restant moins ce qui est déjà dans le panier
export function calculePromos(unites: Unite[], packs: Pack[], stock: EnStock[]): { remise: number; promos: Promo[] } {
  if (packs.some((p) => p.lignes.some((l) => ligneRestreinte(l)))) return calculePromosRestreintes(unites, packs, stock);
  const parCategorie = (id: string) => unites.filter((u) => u.categorieId === id).sort((a, b) => b.prix - a.prix);
  const besoin = (p: Pack, id: string) => p.lignes.filter((l) => l.categorieId === id).reduce((s, l) => s + l.quantite, 0);
  const categories = [...new Set(packs.flatMap((p) => p.lignes.map((l) => l.categorieId)))];
  const triees = new Map(categories.map((id) => [id, parCategorie(id)] as const));

  // 1. Essaie toutes les répartitions et garde la plus avantageuse
  let mieux = { remise: 0, fois: packs.map(() => 0) };
  const essaie = (i: number, fois: number[]) => {
    const pris = categories.map((id) => packs.reduce((s, p, k) => s + (fois[k] ?? 0) * besoin(p, id), 0));
    if (categories.some((id, c) => pris[c]! > triees.get(id)!.length)) return false;
    if (i === packs.length) {
      const normal = categories.reduce((s, id, c) => s + somme(triees.get(id)!.slice(0, pris[c]!)), 0);
      const remise = normal - packs.reduce((s, p, k) => s + fois[k]! * p.prix, 0);
      if (remise > mieux.remise) mieux = { remise, fois };
      return true;
    }
    const vide = packs[i]!.lignes.length === 0;
    let n = 0;
    const possibles: number[] = [0];
    while (!vide && essaieSeul(i, fois, n + 1)) possibles.push(++n);
    possibles.reverse().forEach((x) => essaie(i + 1, [...fois, x]));
    return true;
  };
  const essaieSeul = (i: number, fois: number[], n: number) =>
    categories.every((id) => {
      const dejaPris = fois.reduce((s, f, k) => s + f * besoin(packs[k]!, id), 0);
      return dejaPris + n * besoin(packs[i]!, id) <= triees.get(id)!.length;
    });
  essaie(0, []);

  // 2. Range les articles dans les promos gagnées
  const reste = new Map<string, Unite[]>(categories.map((id) => [id, [...triees.get(id)!]]));
  const gagnees = packs.map((p, k) => {
    const utilisees: Unite[] = [];
    for (let n = 0; n < mieux.fois[k]!; n++)
      for (const l of p.lignes) utilisees.push(...reste.get(l.categorieId)!.splice(0, l.quantite));
    return utilisees;
  });

  // 3. Prépare les ronds de chaque barre
  const promos = packs.map((pack, k): Promo => {
    const fois = mieux.fois[k]!;
    const source = fois ? [...gagnees[k]!] : [...reste.values()].flat();
    const propositions = stock
      .filter((s) => s.quantite > 0)
      .sort((a, b) => b.prix - a.prix)
      .flatMap((s) => Array.from({ length: Math.min(s.quantite, 10) }, (_, n) => ({ s, n })))
      .sort((a, b) => a.n - b.n); // d'abord des articles différents
    let possible = true;
    const cases: Case[] = [];
    for (const l of pack.lignes)
      for (let n = 0; n < l.quantite; n++) {
        const u = source.findIndex((x) => x.categorieId === l.categorieId);
        if (u >= 0) {
          const unite = source.splice(u, 1)[0]!;
          cases.push({ categorieId: l.categorieId, unite, photo: unite.photo });
          continue;
        }
        const s = propositions.findIndex((x) => x.s.categorieId === l.categorieId);
        if (s < 0) { possible = false; continue; }
        const choix = propositions.splice(s, 1)[0]!;
        cases.push({ categorieId: l.categorieId, unite: null, photo: choix.s.photo });
      }
    cases.sort((a, b) => (new Set(pack.lignes.map((l) => l.categorieId)).size > 1 ? 0 : Number(!a.unite) - Number(!b.unite)));
    const uneCategorie = new Set(pack.lignes.map((l) => l.categorieId)).size === 1;
    const dejaUnePiece = unites.some((u) => pack.lignes.some((l) => l.categorieId === u.categorieId));
    // La visibilité dépend du meilleur panier possible, pas du choix d'un article moins cher.
    const tous:Unite[]=[...unites,...stock.flatMap(s=>Array.from({length:Math.max(0,Math.min(s.quantite,10))},()=>s))];
    const meilleur=categories.reduce((t,id)=>t+somme(tous.filter(x=>x.categorieId===id).sort((a,b)=>b.prix-a.prix).slice(0,besoin(pack,id))),0);
    return {
      pack,
      fois,
      remise: fois ? somme(gagnees[k]!) - fois * pack.prix : 0,
      cases,
      // cachée si elle est impossible, si elle ne fait rien gagner, ou si 4 PAIRES sans aucune paire
      visible: fois > 0 || (unites.length > 0 && cases.length > 0 && possible && meilleur > pack.prix && (!uneCategorie || dejaUnePiece)),
    };
  });

  return { remise: mieux.remise, promos };
}


/** Même règle que `calculerPacks` pour les packs limités : une ligne vide mais restreinte n'accepte rien. */
function calculePromosRestreintes(unites: Unite[], packs: Pack[], stock: EnStock[]): { remise: number; promos: Promo[] } {
  const triees = [...unites].sort((a, b) => b.prix - a.prix);
  const ordreDesLignes = (pack: Pack) => pack.lignes.map((_, rang) => rang).sort((a, b) => {
    const choix = (l: LignePromo) => ligneRestreinte(l) ? (l.produits?.length ?? 0) : Number.MAX_SAFE_INTEGER;
    return choix(pack.lignes[a]!) - choix(pack.lignes[b]!) || a - b;
  });
  const composer = (pieces: readonly Unite[], pack: Pack): { reste: Unite[]; utilisees: Unite[]; somme: number } | null => {
    if (pack.lignes.length === 0) return null;
    const reste = [...pieces], utilisees: Unite[] = [];
    let total = 0;
    for (const rang of ordreDesLignes(pack)) {
      const ligne = pack.lignes[rang]!;
      for (let n = 0; n < ligne.quantite; n++) {
        const place = reste.findIndex((u) => convient(u, ligne));
        if (place < 0) return null;
        const unite = reste.splice(place, 1)[0]!;
        utilisees.push(unite);
        total += unite.prix;
      }
    }
    return { reste, utilisees, somme: total };
  };

  type Etape = { rang: number; remise: number; unites: Unite[] };
  let meilleure: { total: number; suite: Etape[]; reste: Unite[] } = { total: 0, suite: [], reste: triees };
  let essais = 0;
  const chercher = (reste: readonly Unite[], suite: Etape[], total: number) => {
    if (total > meilleure.total) meilleure = { total, suite, reste: [...reste] };
    packs.forEach((pack, rang) => {
      if (essais >= 4000) return;
      const essai = composer(reste, pack);
      const remise = essai ? essai.somme - pack.prix : 0;
      if (!essai || remise <= 0) return;
      essais++;
      chercher(essai.reste, [...suite, { rang, remise, unites: essai.utilisees }], total + remise);
    });
  };
  chercher(triees, [], 0);

  const fois = packs.map((_, rang) => meilleure.suite.filter((e) => e.rang === rang).length);
  const gagnees = packs.map((_, rang) => meilleure.suite.filter((e) => e.rang === rang).flatMap((e) => e.unites));
  const promos = packs.map((pack, rang): Promo => {
    const source = fois[rang] ? [...gagnees[rang]!] : [...meilleure.reste];
    const propositions = stock
      .filter((s) => s.quantite > 0)
      .sort((a, b) => b.prix - a.prix)
      .flatMap((s) => Array.from({ length: Math.min(s.quantite, 10) }, (_, n) => ({ s, n })))
      .sort((a, b) => a.n - b.n);
    let possible = true;
    const cases: Case[] = [];
    for (const ligne of pack.lignes)
      for (let n = 0; n < ligne.quantite; n++) {
        const u = source.findIndex((x) => convient(x, ligne));
        if (u >= 0) {
          const unite = source.splice(u, 1)[0]!;
          cases.push({ categorieId: ligne.categorieId, unite, photo: unite.photo });
          continue;
        }
        const s = propositions.findIndex((x) => convient(x.s, ligne));
        if (s < 0) { possible = false; continue; }
        const choix = propositions.splice(s, 1)[0]!;
        cases.push({ categorieId: ligne.categorieId, unite: null, photo: choix.s.photo });
      }
    cases.sort((a, b) => (new Set(pack.lignes.map((l) => l.categorieId)).size > 1 ? 0 : Number(!a.unite) - Number(!b.unite)));
    const uneCategorie = new Set(pack.lignes.map((l) => l.categorieId)).size === 1;
    const dejaUnePiece = unites.some((u) => pack.lignes.some((l) => convient(u, l)));
    const tous: Unite[] = [...unites, ...stock.flatMap((s) => Array.from({ length: Math.max(0, Math.min(s.quantite, 10)) }, () => s))];
    const meilleur = composer(tous, pack)?.somme ?? 0;
    return {
      pack,
      fois: fois[rang]!,
      remise: fois[rang] ? somme(gagnees[rang]!) - fois[rang]! * pack.prix : 0,
      cases,
      visible: fois[rang]! > 0 || (unites.length > 0 && cases.length > 0 && possible && meilleur > pack.prix && (!uneCategorie || dejaUnePiece)),
    };
  });
  return { remise: meilleure.total, promos };
}
