/** Géométrie de la carte : dimensions, régions et hasard reproductible. */
import type { Zone } from "../../shared/contract";

export const L = 96, H = 72, TUILE = 16;
export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };

export const idx = (x: number, y: number) => y * L + x;
export const dedans = (x: number, y: number) => x >= 0 && y >= 0 && x < L && y < H;

/** Région d'un point, une fois la frontière déformée de `vague` cases. */
function region(x: number, y: number, vague: number): Zone {
  if (x + vague >= 31 && x + vague <= 65 && y + vague >= 23 && y + vague <= 48) return "village";
  const dx = (x + vague - 48) / 48, dy = (y + vague - 36) / 36;
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? "foret" : "ruines";
  return dy < 0 ? "montagne" : "port";
}

const onde = (x: number, y: number) => Math.sin(x * 0.7) + Math.sin(y * 0.9);

/** Région d'une case. Les frontières ondulent un peu pour ne pas paraître tirées à la règle. */
export const zoneDe = (x: number, y: number): Zone => region(x, y, Math.round(onde(x, y)));

/** Suite de nombres pseudo-aléatoires : la carte est la même à chaque partie. */
export function hasard(graine: number) {
  return () => {
    graine = (graine + 0x6d2b79f5) | 0;
    let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Valeur fixe entre 0 et 1 pour un couple d'entiers. */
export const grain = (x: number, y: number) => (Math.imul(Math.imul(x, 374761393) ^ Math.imul(y, 668265263), 1274126177) >>> 0) / 4294967296;

/** Bruit lissé : deux voisins donnent des valeurs proches. */
export function bruit(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  const a = grain(i, j) + (grain(i + 1, j) - grain(i, j)) * s, b = grain(i, j + 1) + (grain(i + 1, j + 1) - grain(i, j + 1)) * s;
  return a + (b - a) * t;
}

/** Région d'un point quelconque (en cases), à la frontière irrégulière : sert à peindre des transitions douces. */
export const zonePeinte = (x: number, y: number): Zone =>
  region(x - 0.5, y - 0.5, onde(x - 0.5, y - 0.5) * 0.7 + (bruit(x * 0.8, y * 0.8) - 0.5) * 3 + (bruit(x * 3, y * 3) - 0.5) * 1.2);
