/** Une taille propre au produit : espaces simples, pas d'espace aux extrémités, lettres majuscules. */
export function normaliserTaille(taille: string): string {
  return taille.trim().replace(/\s+/g, " ").toUpperCase();
}

export function erreurTaille(taille: string, existantes: readonly string[]): string | null {
  const propre = normaliserTaille(taille);
  if (!propre) return "Écris une taille.";
  if (propre.length > 12) return "12 caractères au maximum.";
  if (existantes.some((t) => normaliserTaille(t) === propre)) return "Cette taille existe déjà.";
  return null;
}

function rangTaille(taille: string): number {
  const propre = normaliserTaille(taille);
  const lettres = ["XS", "S", "M", "L", "XL", "XXL", "3XL", "4XL"];
  const rang = lettres.indexOf(propre);
  if (rang !== -1) return rang + 1;
  if (/^\d+([.,]\d+)?$/.test(propre)) return Number(propre.replace(",", "."));
  const fraction = /^(\d+) (\d+)\/(\d+)$/.exec(propre);
  if (fraction && Number(fraction[3]) > 0) {
    return Number(fraction[1]) + Number(fraction[2]) / Number(fraction[3]);
  }
  return 1_000_000;
}

export function ordonnerTailles(tailles: readonly string[]): string[] {
  return [...new Set(tailles)].sort((a, b) => rangTaille(a) - rangTaille(b) || a.localeCompare(b));
}

/** La confirmation ne promet jamais de conserver un stock qui sera retiré. */
export function confirmationTaille(taille: string, stock: number): string {
  return stock > 0
    ? `Supprimer la taille ${taille} ? ${stock} ${stock === 1 ? "pièce sera retirée" : "pièces seront retirées"} du stock.`
    : `Supprimer la taille ${taille} ?`;
}
