import { réveillerCycles } from "./bulles-cycle";
// Moteur partagé par toutes les bulles de la page : une seule boucle de dessin pour la poussière,
// un seul observateur d'écran, la surveillance des téléphones lents et l'effet de profondeur.
// Tout s'arrête quand la dernière bulle est retirée. À n'appeler que dans le navigateur.

type Point = { x: number; y: number; r: number; v: number; f: number };
type Poussiere = {
  toile: HTMLCanvasElement;
  dessin: CanvasRenderingContext2D;
  devant: boolean;
  points: Point[];
  largeur: number;
  hauteur: number;
};

const bulles = new Map<HTMLElement, Poussiere[]>();
let oeil: IntersectionObserver | null = null;
let tailles: ResizeObserver | null = null;
let flou: HTMLCanvasElement | null = null;
let tourne = 0;
let avant = 0;
let nombreImages = 0;
let depuis = 0;
let lent = 0;
let prevu = false;
let survol = false;

const calme = () => window.matchMedia("(prefers-reduced-motion:reduce)").matches;
const leger = () => document.body.classList.contains("leger");

function grainFlou(): HTMLCanvasElement {
  if (flou) return flou;
  flou = document.createElement("canvas");
  flou.width = flou.height = 32;
  const g = flou.getContext("2d");
  if (g) {
    const degrade = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    degrade.addColorStop(0, "#fff");
    degrade.addColorStop(1, "#fff0");
    g.fillStyle = degrade;
    g.fillRect(0, 0, 32, 32);
  }
  return flou;
}

function mesurer(p: Poussiere) {
  const densite = Math.min(window.devicePixelRatio || 1, 1.5);
  p.largeur = p.toile.clientWidth;
  p.hauteur = p.toile.clientHeight;
  p.toile.width = p.largeur * densite;
  p.toile.height = p.hauteur * densite;
  p.dessin.setTransform(densite, 0, 0, densite, 0, 0);
}

// Téléphone lent : si l'image saccade 4 s de suite, on coupe les effets lourds.
function surveille(t: number) {
  if (!depuis || t - depuis > 4000) {
    depuis = t;
    nombreImages = 0;
    return;
  }
  nombreImages++;
  if (t - depuis >= 2000) {
    lent = nombreImages / ((t - depuis) / 1000) < 40 ? lent + 1 : 0;
    depuis = t;
    nombreImages = 0;
    if (lent >= 2) document.body.classList.add("leger");
  }
}

function peindre(o:Poussiere,t:number,dt:number) {
      const { dessin: g, largeur: L, hauteur: H, devant } = o;
      if (!L) return;
      g.clearRect(0, 0, L, H);
      for (const p of o.points) {
        p.y -= p.v * dt;
        if (p.y < -0.04) p.y = 1.04;
        const x = (p.x + Math.sin(t / 4000 + p.f) * 0.012) * L;
        const y = p.y * H;
        g.globalAlpha = Math.max(0, (devant ? 0.07 : 0.25) + (devant ? 0.06 : 0.3) * Math.sin(t / 1400 + p.f));
        if (devant) {
          g.drawImage(grainFlou(), x - p.r, y - p.r, p.r * 2, p.r * 2);
          continue;
        }
        g.fillStyle = "#fff";
        g.beginPath();
        g.arc(x, y, p.r, 0, 6.29);
        g.fill();
      }
}
function dessine(t: number) {
  surveille(t);
  if (leger()) {
    tourne = 0;
    return;
  }
  const dt = Math.min((t - avant) / 1000, 0.05);
  avant = t;
  let actives = 0;
  for (const [element, poussieres] of bulles) {
    if (!element.classList.contains("actif") || element.dataset["poussierePause"] === "true") continue;
    actives++;
    for (const o of poussieres) {
      peindre(o,t,dt);
    }
  }
  tourne = actives > 0 && !document.hidden ? window.requestAnimationFrame(dessine) : 0;
}

function reveille() {
  if (!tourne && bulles.size > 0 && !calme() && !leger()) {
    depuis = 0;
    avant = performance.now();
    tourne = window.requestAnimationFrame(dessine);
  }
}

// Profondeur : les articles bougent plus que le décor quand la page défile.
function profondeur() {
  prevu = false;
  if (calme()) return;
  const h = window.innerHeight;
  for (const element of bulles.keys()) {
    if (!element.classList.contains("actif") || element.dataset["poussierePause"] === "true") continue;
    const r = element.getBoundingClientRect();
    element.style.setProperty("--sy", (((r.top + r.height / 2 - h / 2) / h) * 1.6).toFixed(3));
  }
}
function auDefilement() {
  if (!prevu) {
    prevu = true;
    window.requestAnimationFrame(profondeur);
  }
}

function auPointeur(evenement: PointerEvent) {
  const element = evenement.currentTarget as HTMLElement;
  const r = element.getBoundingClientRect();
  element.style.setProperty("--mx", String(((evenement.clientX - r.left) / r.width - 0.5) * -2));
  element.style.setProperty("--my", String(((evenement.clientY - r.top) / r.height - 0.5) * -1.4));
}
function auDepart(evenement: PointerEvent) {
  const element = evenement.currentTarget as HTMLElement;
  element.style.setProperty("--mx", "0");
  element.style.setProperty("--my", "0");
}

export function securiserBulle(element:HTMLElement) { element.dataset["secours"]="true"; }
function remettre(element:HTMLElement) {
  const r=element.getBoundingClientRect();
  // Une promo en attente dans la piste est coupée par elle : seule la partie réellement affichée compte.
  const piste=element.closest<HTMLElement>(".piste")?.getBoundingClientRect();
  const gauche=Math.max(0,piste?.left??0),droite=Math.min(window.innerWidth,piste?.right??window.innerWidth);
  const largeur=Math.max(0,Math.min(r.right,droite)-Math.max(r.left,gauche));
  const hauteur=Math.max(0,Math.min(r.bottom,window.innerHeight)-Math.max(r.top,0));
  const ratio=r.width*r.height>0?largeur*hauteur/(r.width*r.height):0;
  element.classList.toggle("actif",ratio>0.12);
  if(ratio>0.35)element.classList.add("vue");
  return ratio;
}
function reprendre() { for(const e of bulles.keys()){oeil?.unobserve(e);oeil?.observe(e);remettre(e);}réveillerCycles();reveille(); }

function demarrer() {
  survol = window.matchMedia("(hover:hover)").matches && !calme();
  oeil = new IntersectionObserver(
    (entrees) => {
      for (const entree of entrees) {
        entree.target.classList.toggle("actif", entree.intersectionRatio > 0.12);
        if (entree.intersectionRatio > 0.35) entree.target.classList.add("vue");
      }
      réveillerCycles();reveille();
    },
    { threshold: [0, 0.12, 0.35, 0.6] },
  );
  tailles = new ResizeObserver((entrees) => {
    for (const entree of entrees) {
      for (const poussieres of bulles.values()) {
        const p = poussieres.find((x) => x.toile === entree.target);
        if (p) { mesurer(p);for(const e of bulles.keys())remettre(e); if([...bulles].some(([e,ps])=>ps.includes(p)&&e.dataset["poussierePause"]==="true"))peindre(p,0,0); }
      }
    }
  });
  document.addEventListener("visibilitychange", reprendre);
  window.addEventListener("pageshow",reprendre);
  window.addEventListener("scroll", auDefilement, { passive: true });
}

function arreter() {
  oeil?.disconnect();
  tailles?.disconnect();
  oeil = null;
  tailles = null;
  if (tourne) window.cancelAnimationFrame(tourne);
  tourne = 0;
  document.removeEventListener("visibilitychange", reprendre);
  window.removeEventListener("pageshow",reprendre);
  window.removeEventListener("scroll", auDefilement);
}

/** Branche une bulle sur le moteur. La fonction renvoyée la débranche (à appeler quand elle est retirée). */
export function compterGrains(densite:number,devant:boolean):number {return Math.round((devant?7:38)*Math.max(0,Math.min(100,densite))/50);}
export function inscrireBulle(element: HTMLElement,options:{pause?:boolean;densite?:number}={}): () => void {
  element.dataset["poussierePause"]=String(options.pause??false);
  if (bulles.size === 0) demarrer();
  const poussieres: Poussiere[] = [];
  element.querySelectorAll("canvas").forEach((toile, rang) => {
    const dessin = toile.getContext("2d");
    if (!dessin) return;
    const devant = rang === 1;
    const p: Poussiere = {
      toile,
      dessin,
      devant,
      largeur: 0,
      hauteur: 0,
      // Poussière fine derrière les articles (38 points), grosse et floue devant (7 points).
      points: Array.from({ length: compterGrains(options.densite??50,devant) }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: devant ? 3 + Math.random() * 5 : 0.5 + Math.random() * 1.5,
        v: (devant ? 0.014 : 0.006) + Math.random() * 0.014,
        f: Math.random() * 6.28,
      })),
    };
    if(options.pause){mesurer(p);peindre(p,0,0);}
    poussieres.push(p);
    tailles?.observe(toile);
  });
  bulles.set(element, poussieres);
  oeil?.observe(element);
  remettre(element);reveille();
  const garde=window.setTimeout(()=>{const visible=remettre(element)>0;if(!options.pause&&visible){const animations=Array.from(element.querySelectorAll<HTMLElement>(".arrive,.l,.prix")).flatMap(e=>typeof e.getAnimations==="function"?e.getAnimations():[]);if(!element.classList.contains("vue")||!animations.some(a=>a.playState==="running"))securiserBulle(element);}},1000);
  if (survol) {
    element.addEventListener("pointermove", auPointeur);
    element.addEventListener("pointerleave", auDepart);
  }
  return () => {
    window.clearTimeout(garde);
    oeil?.unobserve(element);
    for (const p of poussieres) tailles?.unobserve(p.toile);
    element.removeEventListener("pointermove", auPointeur);
    element.removeEventListener("pointerleave", auDepart);
    element.classList.remove("actif");
    bulles.delete(element);
    if (bulles.size === 0) arreter();
  };
}
