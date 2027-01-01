/** L'effet des outils dans le monde. Sans Phaser : cela se teste seul. */
import type { Outil } from "../../shared/professeurs";
import { type Direction, VECTEUR } from "./deplacement";
import { VITESSE } from "./heros";

/** Les bottes de l'arpenteur : 40 % plus vite. */
export const vitesse = (outils: ReadonlySet<Outil>) => VITESSE * (outils.has("bottes") ? 1.4 : 1);

/** La grande épée touche plus large que la petite ; l'arc atteint loin, tout droit (en pixels du monde). */
const PORTEES = { epee: { devant: [-6, 30], cote: 18 }, arc: { devant: [0, 112], cote: 12 } } as const;

/** Le monstre en (px, py) est-il touché par l'arme du héros en (x, y), tourné vers `direction` ? */
export function touche(arme: keyof typeof PORTEES, x: number, y: number, direction: Direction) {
  const [vx, vy] = VECTEUR[direction];
  const { devant: [min, max], cote } = PORTEES[arme];
  return (px: number, py: number) => {
    const d = (px - x) * vx + (py - y) * vy, c = Math.abs((px - x) * vy - (py - y) * vx);
    return d > min && d < max && c < cote;
  };
}
