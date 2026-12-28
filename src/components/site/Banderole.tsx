import type { CSSProperties } from "react";

type Props = { texte: string; fond: string; couleur: string; duree: number };

export function Banderole({ texte, fond, couleur, duree }: Props) {
  const phrases = texte.split("|").map((t) => t.trim()).filter(Boolean);
  if (!phrases.length) return null;
  const largeur = phrases.reduce((s, p) => s + p.length * 10 + 72, 0);
  const fois = Math.max(9, Math.ceil(2600 / largeur));
  const groupe = Array.from({ length: fois }, (_, i) => phrases.map((p, k) => <span key={i + "-" + k}>{p}</span>));
  const style = { "--bd-fond": fond, "--bd-texte": couleur, "--bd-duree": duree + "s" } as CSSProperties;
  return (
    <div className="bd" style={style}>
      <p className="bd-lu">{phrases.join(", ")}</p>
      <div className="bd-piste" aria-hidden="true">
        <div>{groupe}</div>
        <div>{groupe}</div>
      </div>
    </div>
  );
}