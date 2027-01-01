/** Coordonnées (colonne, ligne) relevées sur les planches Ninja Adventure, en tuiles de 16 px. */
import type { Zone } from "../../shared/contract";

export type Planche = "nature" | "house" | "element" | "water";

/** Les sols sont des numéros de tuile : TilesetFloor (22 colonnes), puis TilesetWater (28 colonnes) à partir de EAU. */
export const EAU = 1000;
export const sol = (c: number, r: number) => r * 22 + c;
export const eau = (c: number, r: number) => EAU + r * 28 + c;

/** Pour chaque région : herbe (ou neige, sable) unie, ligne de ses variantes, bloc 3 x 3 du chemin. */
export const SOLS: Record<Zone, { uni: number; decor: number[]; chemin: [number, number] }> = {
  village: { uni: sol(0, 12), decor: [sol(1, 12), sol(2, 12), sol(3, 12), sol(4, 12)], chemin: [0, 7] },
  foret: { uni: sol(11, 12), decor: [sol(12, 12), sol(13, 12), sol(14, 12), sol(15, 12)], chemin: [11, 7] },
  montagne: { uni: sol(0, 19), decor: [sol(1, 19), sol(2, 19), sol(3, 19), sol(4, 19)], chemin: [11, 14] }, // terre brune : un chemin blanc se confondait avec la neige
  ruines: { uni: sol(0, 5), decor: [sol(1, 5), sol(2, 5), sol(3, 5), sol(4, 5)], chemin: [0, 0] },
  port: { uni: sol(11, 5), decor: [sol(12, 5), sol(13, 5), sol(14, 5), sol(15, 5)], chemin: [11, 0] },
};

export type Modele = {
  planche: Planche;
  c: number;
  r: number;
  w: number;
  h: number;
  /** Rectangle bloquant, relatif au coin haut gauche : x, y, largeur, hauteur. Absent : on marche dessus. */
  solide?: [number, number, number, number];
};

const m = (planche: Planche, c: number, r: number, w: number, h: number, solide?: Modele["solide"]): Modele => ({ planche, c, r, w, h, solide });
const arbre = (c: number, r: number) => m("nature", c, r, 2, 2, [0, 1, 2, 1]);
const maison = (c: number, r: number, w: number) => m("house", c, r, w, 3, [0, 1, w, 2]);

export const MODELES = {
  sapin: arbre(2, 0),
  chene: arbre(0, 0),
  arbreRond: arbre(16, 0),
  arbreRose: arbre(14, 0),
  sapinGivre: arbre(8, 0),
  sapinNeige: arbre(10, 0),
  arbreMort: arbre(4, 0),
  grandSapin: m("nature", 0, 2, 4, 3, [0, 2, 4, 1]),
  rocher: m("nature", 15, 10, 2, 2, [0, 0, 2, 2]),
  rocherGris: m("nature", 15, 14, 2, 2, [0, 0, 2, 2]),
  caillou: m("nature", 15, 9, 1, 1, [0, 0, 1, 1]),
  cailloux: m("nature", 18, 9, 1, 1, [0, 0, 1, 1]),
  rocherNeige: m("nature", 4, 12, 1, 1, [0, 0, 1, 1]),
  bouleNeige: m("nature", 5, 12, 1, 1, [0, 0, 1, 1]),
  souche: m("nature", 4, 8, 1, 1, [0, 0, 1, 1]),
  bambou: m("nature", 11, 8, 1, 3, [0, 2, 1, 1]),
  buisson: m("nature", 1, 10, 1, 1, [0, 0, 1, 1]),
  tournesol: m("nature", 0, 11, 1, 1),
  marguerite: m("nature", 6, 11, 1, 1),
  tulipe: m("nature", 3, 11, 1, 1),
  herbes: m("nature", 4, 10, 1, 1),
  maisonOrange: maison(0, 0, 4),
  maisonBeige: maison(4, 0, 4),
  maisonRouge: maison(12, 0, 4),
  maisonSombre: maison(19, 0, 4),
  boutique: maison(16, 0, 3),
  cabane: maison(26, 0, 3),
  igloo: maison(0, 11, 3),
  grandIgloo: maison(6, 11, 3),
  colonne: m("house", 0, 15, 1, 3, [0, 2, 1, 1]),
  pilier: m("house", 7, 17, 1, 2, [0, 1, 1, 1]),
  statueGeante: m("house", 1, 15, 2, 3, [0, 1, 2, 2]),
  statueOrbe: m("house", 3, 15, 2, 2, [0, 1, 2, 1]),
  statueGrenouille: m("house", 3, 17, 2, 2, [0, 1, 2, 1]),
  statueGuerrier: m("house", 5, 17, 2, 2, [0, 1, 2, 1]),
  tonneau: m("element", 1, 0, 1, 1, [0, 0, 1, 1]),
  caisse: m("element", 3, 1, 1, 1, [0, 0, 1, 1]),
  panneau: m("element", 0, 2, 1, 1, [0, 0, 1, 1]),
  barque: m("water", 26, 0, 2, 1),
  nenuphar: m("water", 11, 3, 1, 1),
} satisfies Record<string, Modele>;

export type NomModele = keyof typeof MODELES;
