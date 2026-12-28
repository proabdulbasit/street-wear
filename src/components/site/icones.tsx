import type { SVGProps } from "react";

/** Icônes au trait du site client : 24 × 24 px, trait de 2 px. */
const TRAIT = {
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export function IconeLoupe(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...TRAIT} {...props}>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <path d="M16 16l5 5" />
    </svg>
  );
}

/** Le cabas : panier de l'en-tête et retrait. */
export function IconePanier(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...TRAIT} {...props}>
      <path d="M3 9.5h18l-2 10a1.8 1.8 0 01-1.8 1.5H6.8A1.8 1.8 0 015 19.5zM8 12.5V7a4 4 0 018 0v5.5" />
    </svg>
  );
}

/** Le scooter : livraison. */
export function IconeScooter(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...TRAIT} {...props}>
      <circle cx="5.5" cy="18" r="2.5" />
      <circle cx="18.8" cy="18" r="2.5" />
      <path d="M14 4.5h2.8l2 10.8M8 18h5.5c0-3 1.5-5 4.3-6M3 14.5c0-2.5 1.8-4 4.5-4H12V14M3 7h6" />
    </svg>
  );
}
