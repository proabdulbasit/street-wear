export const NOM_PRODUIT_MAX = 160;

/** Nom commun au catalogue, au panier et aux nouvelles copies de commande. */
export function nomProduit(p: {nom?: string; titre?: string; modele?: string | null; marque?: {nom: string} | null; chaussure?: boolean}): string {
  const modele = p.modele?.trim() ?? '';
  const marque = p.marque?.nom.trim() ?? '';
  if (!modele) return p.nom ?? p.titre ?? '';
  return [marque, modele].filter(Boolean).join(' ');
}
export function cleMarque(nom: string): string { return nom.trim().replace(/\s+/g, ' ').toLowerCase(); }
/** Suggestions uniquement : aucune écriture avant validation du propriétaire. */
export function proposerIdentite(nom: string, marques: readonly {id: string; nom: string}[]) {
  const propre = nom.trim().replace(/\s+/g, ' ');
  const marque = [...marques].sort((a,b)=>b.nom.length-a.nom.length).find(m=>cleMarque(propre).startsWith(`${cleMarque(m.nom)} `));
  return {marqueId: marque?.id ?? null, modele: marque ? propre.slice(marque.nom.length).trim() : propre};
}

export function identiteValide(p:{modele:string;marqueId:string|null;chaussure:boolean}):boolean {return p.modele.trim().length>0&&p.modele.trim().length<=40&&Boolean(p.marqueId);}
