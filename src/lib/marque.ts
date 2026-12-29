// Logos, icônes et nom de départ du site. Les fichiers sont dans public/images, tels que fournis.
// Le numéro de version à la fin des adresses fait recharger les icônes par les navigateurs.
const VERSION = "?v=2";

export const NOM_SITE = "StreetWear";
export const NOM_PANEL = "StreetWear Admin";
export const DESCRIPTION_SITE = "Ton style commence ici. | Jouw stijl begint hier.";

/** Logo horizontal pour fond clair : 2114 × 816. */
export const LOGO_SITE = {
  src: "/images/logo-site-net.svg?v=3",
  width: 2114,
  height: 816,
} as const;
/** Logo horizontal pour fond foncé : 2174 × 876. */
export const LOGO_SITE_FONCE = { src: "/images/logo-site-fond-fonce.svg", width: 2174, height: 876 } as const;
/** Logo vertical, carré. */
export const LOGO_VERTICAL = { src: "/images/logo-vertical.svg", width: 1300, height: 1300 } as const;

/** Icônes communes au site et au panel. */
export const LIENS_ICONES = [
  { rel: "icon", type: "image/png", sizes: "32x32", href: `/images/icone-32.png${VERSION}` },
  { rel: "icon", type: "image/svg+xml", href: `/images/icone.svg${VERSION}` },
  { rel: "apple-touch-icon", sizes: "180x180", href: `/images/icone-180.png${VERSION}` },
];

export const MANIFEST_SITE = { rel: "manifest", href: `/site.webmanifest${VERSION}` };
export const MANIFEST_PANEL = { rel: "manifest", href: `/admin.webmanifest${VERSION}` };
