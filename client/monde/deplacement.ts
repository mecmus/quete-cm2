/** Déplacement du héros sur la grille, en pixels du monde. (x, y) est le centre du sprite de 16 px. */
import { H, L, TUILE } from "./carte";

export type Direction = "bas" | "haut" | "gauche" | "droite";
/** Colonne de la planche de sprites pour chaque direction. */
export const COLONNE: Record<Direction, number> = { bas: 0, haut: 1, gauche: 2, droite: 3 };
export const VECTEUR: Record<Direction, [number, number]> = { bas: [0, 1], haut: [0, -1], gauche: [-1, 0], droite: [1, 0] };

export type Bloque = (x: number, y: number) => boolean;

/** La boîte de collision tient aux pieds : 10 px de large, 8 px de haut. */
export function collision(px: number, py: number, bloque: Bloque): boolean {
  for (const x of [px - 5, px + 4.99])
    for (const y of [py, py + 7.99]) {
      const i = Math.floor(x / TUILE), j = Math.floor(y / TUILE);
      if (i < 0 || j < 0 || i >= L || j >= H || bloque(i, j)) return true;
    }
  return false;
}

/** Avance axe par axe, pour glisser le long des murs. */
export function avancer(x: number, y: number, dx: number, dy: number, bloque: Bloque): { x: number; y: number } {
  if (dx && !collision(x + dx, y, bloque)) x += dx;
  if (dy && !collision(x, y + dy, bloque)) y += dy;
  return { x, y };
}

export function directionDe(dx: number, dy: number, avant: Direction): Direction {
  if (!dx && !dy) return avant;
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? "gauche" : "droite";
  return dy < 0 ? "haut" : "bas";
}

/** Zoom entier le plus grand qui montre au moins 20 x 13 cases (jamais sous 2). */
export const zoomEntier = (largeur: number, hauteur: number) => Math.max(2, Math.floor(Math.min(largeur / (20 * TUILE), hauteur / (13 * TUILE))));
