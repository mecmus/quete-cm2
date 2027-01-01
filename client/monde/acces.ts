/** Qui peut aller où : cases atteignables selon les outils, et retour à une position sûre. */
import type { Position } from "../../shared/contract";
import type { Outil } from "../../shared/professeurs";
import type { Carte, Personnage } from "./carte";
import { collision } from "./deplacement";
import { dedans, idx, L, type Point, TUILE } from "./geo";
import { QUAIS } from "./lieux";

/** Les cases que les obstacles ferment encore. La barque reste un obstacle : on la prend, on ne la traverse pas. */
export function casesFermees(c: Carte, ouverts: (o: Carte["obstacles"][number]) => boolean): Set<number> {
  const s = new Set<number>();
  for (const o of c.obstacles) {
    if (o.id !== "barque" && ouverts(o)) continue;
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) s.add(idx(x, y));
  }
  return s;
}

/** Cases atteignables à pied (et en barque avec la rame) depuis le départ. */
export function atteignables(c: Carte, outils: readonly Outil[] = [], { buissons = true } = {}): Set<number> {
  const bloque = casesFermees(c, (o) => outils.includes(o.outil));
  if (buissons) for (const b of c.buissons) bloque.add(idx(b.x, b.y));
  const vus = new Set([idx(c.depart.x, c.depart.y)]);
  const file = [c.depart];
  const voir = ({ x, y }: Point) => {
    const i = idx(x, y);
    if (!dedans(x, y) || c.murs[i] || bloque.has(i) || vus.has(i)) return;
    vus.add(i);
    file.push({ x, y });
  };
  const rame = outils.includes("rame");
  for (const p of file) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) voir({ x: p.x + dx, y: p.y + dy });
    if (rame) QUAIS.forEach((q, i) => q.x === p.x && q.y === p.y && voir(QUAIS[1 - i]));
  }
  return vus;
}

/** Cases voisines d'un personnage, d'où l'on peut lui parler. */
export function abords(p: Personnage): Point[] {
  const out: Point[] = [];
  for (let x = p.x; x < p.x + p.w; x++) out.push({ x, y: p.y - 1 }, { x, y: p.y + p.h });
  for (let y = p.y; y < p.y + p.h; y++) out.push({ x: p.x - 1, y }, { x: p.x + p.w, y });
  return out.filter((c) => dedans(c.x, c.y));
}

/** Le héros posé au centre d'une case. */
export const surCase = (x: number, y: number): Position => ({ x: x * TUILE + 8, y: y * TUILE + 6 });

/**
 * Une position enregistrée est gardée si le héros peut en repartir. Sinon (devenue un mur, une porte ou un lieu
 * fermé) il revient à l'endroit libre le plus proche.
 */
export function positionSure(c: Carte, p: Position | undefined, outils: readonly Outil[] = []): Position {
  if (!p) return surCase(c.depart.x, c.depart.y);
  const libres = atteignables(c, outils, { buissons: false });
  // Les buissons coupés repoussent et les portes font entrer : on n'y pose pas le héros.
  for (const b of c.buissons) libres.delete(idx(b.x, b.y));
  for (const m of c.maisons) libres.delete(idx(m.porte.x, m.porte.y));
  const pieds = idx(Math.floor(p.x / TUILE), Math.floor((p.y + 4) / TUILE));
  const fermees = casesFermees(c, () => false);
  if (libres.has(pieds) && !collision(p.x, p.y, (x, y) => c.murs[idx(x, y)] === 1 || fermees.has(idx(x, y)))) return p;
  let mieux = surCase(c.depart.x, c.depart.y), distance = Infinity;
  for (const i of libres) {
    const s = surCase(i % L, Math.floor(i / L));
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d >= distance) continue;
    distance = d;
    mieux = s;
  }
  return mieux;
}
