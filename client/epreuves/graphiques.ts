/**
 * Tableau, diagramme en barres, courbe et diagramme circulaire, en SVG.
 * Le dessin fait 320 unités de large : affiché sur au moins 290 px (téléphone), son texte de 18 unités dépasse 16 px.
 * Aucun sens ne passe par la seule couleur (motifs, numéros, étiquettes). Le titre et le texte alternatif
 * décrivent les données, jamais la réponse.
 */
import type { Visuel } from "../../shared/contract";
import { h } from "../dom";
import { svg } from "./svg";

type De<T extends Visuel["type"]> = Extract<Visuel, { type: T }>;
export type Graphique = De<"tableau" | "barres" | "courbe" | "circulaire">;

const TRAIT = "#2b1d14", FOND = "#fffdf7", GRILLE = "#7a6a58", ENTETE = "#f1e4c3";
const LARGEUR = 320;
let compteur = 0;

const texte = (x: number, y: number, contenu: string, ancre = "middle", gras = false) =>
  svg("text", { x, y, "text-anchor": ancre, "font-size": 18, fill: TRAIT, ...(gras && { "font-weight": 800 }) }, contenu);
const ligne = (x1: number, y1: number, x2: number, y2: number, attrs: Record<string, string | number> = {}) =>
  svg("line", { x1, y1, x2, y2, stroke: GRILLE, "stroke-width": 1.5, ...attrs });
const cadre = (type: string, hauteur: number, description: string, ...enfants: SVGElement[]) =>
  svg("svg", { class: `visuel ${type}`, viewBox: `0 0 ${LARGEUR} ${hauteur}`, role: "img", "aria-label": description }, ...enfants);

function tableau(v: De<"tableau">) {
  const lignes = [v.entetes, ...v.lignes], col = (LARGEUR - 4) / v.entetes.length, pas = 36;
  const cases = lignes.flatMap((l, j) => l.flatMap((c, i) => [
    svg("rect", { x: 2 + i * col, y: 2 + j * pas, width: col, height: pas, fill: j === 0 || i === 0 ? ENTETE : FOND, stroke: TRAIT, "stroke-width": 1.5 }),
    texte(2 + i * col + col / 2, 2 + j * pas + 24, c, "middle", j === 0),
  ]));
  const description = `Tableau. ${v.lignes.map((l) => l.map((c, i) => `${v.entetes[i]} : ${c}`).join(", ")).join(". ")}.`;
  return cadre("tableau", lignes.length * pas + 4, description, ...cases);
}

const GAUCHE = 44, DROITE = 312, HAUT = 36, BAS = 246;
/** « mercredi » ne tient pas sous sa barre : tous les jours sont alors abrégés de la même façon. */
const courts = (noms: string[]) => (noms.some((n) => n.length > 6) ? noms.map((n) => `${n.slice(0, 3)}.`) : noms);

/** Axe gradué : un trait plein et un nombre à chaque graduation, un trait en pointillé à mi-chemin. */
function axes(v: De<"barres" | "courbe">) {
  const y = (valeur: number) => BAS - (valeur / v.max) * (BAS - HAUT);
  const traits: SVGElement[] = [texte(4, 18, `En ${v.unite}`, "start")];
  for (let demi = 0; demi * v.pas <= v.max * 2; demi++) {
    const valeur = (demi * v.pas) / 2;
    if (demi % 2) traits.push(ligne(GAUCHE, y(valeur), DROITE, y(valeur), { "stroke-dasharray": "3 4", "stroke-width": 1 }));
    else traits.push(ligne(GAUCHE - 4, y(valeur), DROITE, y(valeur)), texte(GAUCHE - 8, y(valeur) + 6, String(valeur), "end"));
  }
  traits.push(ligne(GAUCHE, HAUT - 6, GAUCHE, BAS, { stroke: TRAIT, "stroke-width": 3 }), ligne(GAUCHE, BAS, DROITE, BAS, { stroke: TRAIT, "stroke-width": 3 }));
  return { y, traits };
}

function hachures(id: string, fond: string, dessin: SVGElement[]) {
  return svg("pattern", { id, width: 8, height: 8, patternUnits: "userSpaceOnUse" }, svg("rect", { width: 8, height: 8, fill: fond }), ...dessin);
}

function barresOuCourbe(v: De<"barres" | "courbe">) {
  const { y, traits } = axes(v), tranche = (DROITE - GAUCHE) / v.series.length;
  const milieu = (i: number) => GAUCHE + tranche * (i + 0.5);
  const etiquettes = v.series.map((s) => s.nom);
  const noms = (v.type === "barres" ? courts(etiquettes) : etiquettes).map((nom, i) => texte(milieu(i), BAS + 22, nom));
  const id = `graphe-${++compteur}`;
  const donnees = v.type === "barres"
    ? [svg("defs", {}, hachures(id, "#e2a15c", [svg("path", { d: "M0 8 L8 0", stroke: "#7a2e0c", "stroke-width": 2 })])),
      ...v.series.map((s, i) => svg("rect", { class: "barre-valeur", x: milieu(i) - tranche * 0.32, y: y(s.valeur), width: tranche * 0.64, height: BAS - y(s.valeur), fill: `url(#${id})`, stroke: TRAIT, "stroke-width": 2 }))]
    : [svg("polyline", { points: v.series.map((s, i) => `${milieu(i)},${y(s.valeur)}`).join(" "), fill: "none", stroke: "#1456c9", "stroke-width": 3 }),
      ...v.series.map((s, i) => svg("circle", { class: "point-valeur", cx: milieu(i), cy: y(s.valeur), r: 5, fill: TRAIT }))];
  const description = `${v.type === "barres" ? "Diagramme en barres" : "Courbe"}, en ${v.unite}. ${v.series.map((s) => `${s.nom} : ${s.valeur}`).join(", ")}.`;
  return cadre(v.type, BAS + 30, description, ...traits, ...donnees, ...noms);
}

/** Quatre motifs bien différents : hachures, points, carreaux, traits couchés. */
const MOTIFS: [string, () => SVGElement[]][] = [
  ["#f3b27a", () => [svg("path", { d: "M0 8 L8 0", stroke: TRAIT, "stroke-width": 1.5 })]],
  ["#bcd8ff", () => [svg("circle", { cx: 4, cy: 4, r: 2, fill: TRAIT })]],
  ["#cdeab5", () => [svg("path", { d: "M0 0 H8 M0 0 V8", stroke: TRAIT, "stroke-width": 1.5 })]],
  ["#fff3b0", () => [svg("path", { d: "M0 4 H8", stroke: TRAIT, "stroke-width": 2 })]],
];
const FRACTIONS: Record<string, string> = { "1/2": "la moitié", "1/4": "un quart", "3/4": "trois quarts", "1/8": "un huitième", "3/8": "trois huitièmes", "5/8": "cinq huitièmes", "7/8": "sept huitièmes" };

function circulaire(v: De<"circulaire">) {
  const cx = 160, cy = 112, r = 96, id = `graphe-${++compteur}`;
  const point = (huitiemes: number, rayon: number): [number, number] => {
    const a = (huitiemes / 8) * 2 * Math.PI - Math.PI / 2;
    return [cx + rayon * Math.cos(a), cy + rayon * Math.sin(a)];
  };
  const defs = svg("defs", {}, ...v.parts.map((_, i) => hachures(`${id}-${i}`, MOTIFS[i][0], MOTIFS[i][1]())));
  const dessin: SVGElement[] = [defs];
  const numeros: SVGElement[] = [];
  let debut = 0;
  v.parts.forEach((p, i) => {
    const taille = (p.num * 8) / p.den;
    const [x1, y1] = point(debut, r), [x2, y2] = point(debut + taille, r), [nx, ny] = point(debut + taille / 2, r * 0.66);
    dessin.push(svg("path", { class: "secteur", d: `M${cx} ${cy} L${x1} ${y1} A${r} ${r} 0 ${taille > 4 ? 1 : 0} 1 ${x2} ${y2} Z`, fill: `url(#${id}-${i})`, stroke: TRAIT, "stroke-width": 2.5 }));
    numeros.push(svg("circle", { cx: nx, cy: ny, r: 13, fill: FOND, stroke: TRAIT, "stroke-width": 1.5 }), texte(nx, ny + 6, String(i + 1), "middle", true));
    debut += taille;
  });
  // huit repères autour du disque, pour lire les quarts et les huitièmes
  const reperes = Array.from({ length: 8 }, (_, k) => ligne(...point(k, r + 2), ...point(k, r + 11), { stroke: TRAIT, "stroke-width": 2.5 }));
  const legende = v.parts.flatMap((p, i) => {
    const x = i % 2 ? 170 : 14, y = 236 + Math.floor(i / 2) * 32;
    return [svg("rect", { x, y, width: 26, height: 22, fill: `url(#${id}-${i})`, stroke: TRAIT, "stroke-width": 1.5 }), texte(x + 34, y + 18, `${i + 1} · ${p.nom}`, "start")];
  });
  const bas = 236 + Math.ceil(v.parts.length / 2) * 32;
  const description = `Diagramme circulaire. Total : ${v.total} ${v.unite}. ${v.parts.map((p) => `${p.nom} : ${FRACTIONS[`${p.num}/${p.den}`] ?? `${p.num}/${p.den}`} du disque`).join(", ")}.`;
  return cadre("circulaire", bas + 26, description, ...dessin, ...reperes, ...numeros, ...legende, texte(160, bas + 16, `Total : ${v.total} ${v.unite}`, "middle", true));
}

/** Le titre est un vrai texte de la page : il passe à la ligne tout seul. */
export function graphique(v: Graphique): HTMLElement {
  const dessin = v.type === "tableau" ? tableau(v) : v.type === "circulaire" ? circulaire(v) : barresOuCourbe(v);
  return h("figure", { class: "graphique" }, h("figcaption", {}, v.titre), dessin as unknown as HTMLElement);
}
