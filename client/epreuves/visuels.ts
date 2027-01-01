/** Pizza, barre et demi-droite graduée, dessinées en SVG. */
import type { Visuel } from "../../shared/contract";

const NS = "http://www.w3.org/2000/svg";
export function svg(tag: string, attrs: Record<string, string | number> = {}, ...enfants: (SVGElement | string)[]): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...enfants);
  return el;
}

const COLORIE = "#e2702c", VIDE = "#fdf6e3", TRAIT = "#2b1d14";

/** Les parts coloriées sont aussi hachurées : la couleur ne porte pas seule le sens. */
function hachures(id: string) {
  return svg("defs", {}, svg("pattern", { id, width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" },
    svg("rect", { width: 7, height: 7, fill: COLORIE }), svg("rect", { width: 2.5, height: 7, fill: "#7a2e0c" })));
}
let compteur = 0;

function parts(type: "pizza" | "barre", num: number, den: number): SVGElement {
  const id = `hachure-${++compteur}`;
  const total = Math.max(1, Math.ceil(num / den)); // une fraction plus grande que 1 demande plusieurs dessins
  const largeur = type === "pizza" ? 110 : 320;
  const hauteur = type === "pizza" ? 110 : 56;
  const racine = svg("svg", {
    class: `visuel ${type}`, role: "img", "data-num": num, "data-den": den,
    viewBox: `0 0 ${type === "pizza" ? largeur * total : largeur} ${type === "pizza" ? hauteur : hauteur * total}`,
    "aria-label": `${type === "pizza" ? "Pizza" : "Barre"} partagée en ${den} parts égales, ${num} coloriées`,
  }, hachures(id));
  racine.style.maxWidth = `${(type === "pizza" ? 150 * total : 420)}px`;
  for (let u = 0; u < total; u++)
    for (let i = 0; i < den; i++) {
      const fill = u * den + i < num ? `url(#${id})` : VIDE;
      const style = { fill, stroke: TRAIT, "stroke-width": 2, class: u * den + i < num ? "part pleine" : "part" };
      if (type === "barre") racine.append(svg("rect", { x: 2 + (i * (largeur - 4)) / den, y: u * hauteur + 6, width: (largeur - 4) / den, height: hauteur - 12, ...style }));
      else if (den === 1) racine.append(svg("circle", { cx: u * largeur + 55, cy: 55, r: 50, ...style }));
      else {
        const p = (k: number) => {
          const a = (k / den) * 2 * Math.PI - Math.PI / 2;
          return `${u * largeur + 55 + 50 * Math.cos(a)} ${55 + 50 * Math.sin(a)}`;
        };
        racine.append(svg("path", { d: `M${u * largeur + 55} 55 L${p(i)} A50 50 0 0 1 ${p(i + 1)} Z`, ...style }));
      }
    }
  return racine;
}

export const MARGE = 24, LONGUEUR = 552;
export const abscisse = (k: number, den: number, max: number) => MARGE + (k / (den * max)) * LONGUEUR;

/** Demi-droite de 0 à `max`, chaque unité coupée en `den`. */
export function droite(den: number, max: number, marque?: number): SVGElement {
  const racine = svg("svg", { class: "visuel droite", viewBox: "0 0 600 100", role: "img", "aria-label": `Demi-droite graduée de 0 à ${max}, chaque unité partagée en ${den}` });
  racine.append(svg("line", { x1: MARGE, y1: 52, x2: MARGE + LONGUEUR + 16, y2: 52, stroke: TRAIT, "stroke-width": 4 }),
    svg("path", { d: `M${MARGE + LONGUEUR + 22} 52 l-12 -7 v14 z`, fill: TRAIT }));
  for (let k = 0; k <= den * max; k++) {
    const x = abscisse(k, den, max), unite = k % den === 0;
    racine.append(svg("line", { x1: x, x2: x, y1: unite ? 38 : 44, y2: unite ? 66 : 60, stroke: TRAIT, "stroke-width": unite ? 4 : 2 }));
    if (unite) racine.append(svg("text", { x, y: 97, "text-anchor": "middle", "font-weight": 700, fill: TRAIT }, String(k / den)));
  }
  if (marque !== undefined) {
    const x = abscisse(marque, den, max);
    racine.append(svg("path", { d: `M${x} 46 l-12 -20 h24 z`, fill: COLORIE, stroke: TRAIT, "stroke-width": 2 }), svg("text", { x, y: 20, "text-anchor": "middle", "font-size": 20, "font-weight": 800, fill: TRAIT }, "?"));
  }
  return racine;
}

export const dessiner = (v: Visuel): SVGElement => (v.type === "droite" ? droite(v.den, v.max, v.marque) : parts(v.type, v.num, v.den));
