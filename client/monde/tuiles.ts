/** Coordonnées (colonne, ligne) relevées sur les planches Ninja Adventure, en tuiles de 16 px. */
import type { Zone } from "../../shared/contract";

export type Planche = "floor" | "nature" | "house" | "element" | "water" | "relief" | "reliefDetail" | "detail" | "interieur" | "barque";

export const FICHIERS: Record<Planche, string> = {
  floor: "tilesets/TilesetFloor", nature: "tilesets/TilesetNature", house: "tilesets/TilesetHouse", element: "tilesets/TilesetElement",
  water: "tilesets/TilesetWater", relief: "tilesets/TilesetRelief", reliefDetail: "tilesets/TilesetReliefDetail", detail: "tilesets/TilesetFloorDetail",
  interieur: "tilesets/TilesetInteriorFloor", barque: "decor/Boat",
};

type Case = [number, number];

/** Pour chaque région, dans TilesetFloor : herbe (ou neige, sable) unie, ses variantes, coin du bloc de chemin. */
export const SOLS: Record<Zone, { uni: Case; decor: Case[]; chemin: Case }> = {
  village: { uni: [0, 12], decor: [[1, 12], [2, 12], [3, 12], [4, 12]], chemin: [0, 7] },
  foret: { uni: [11, 12], decor: [[12, 12], [13, 12], [14, 12], [15, 12]], chemin: [11, 7] },
  montagne: { uni: [0, 19], decor: [[1, 19], [2, 19], [3, 19], [4, 19]], chemin: [11, 14] }, // terre brune : un chemin blanc se confondait avec la neige
  ruines: { uni: [0, 5], decor: [[1, 5], [2, 5], [3, 5], [4, 5]], chemin: [0, 0] },
  port: { uni: [11, 5], decor: [[12, 5], [13, 5], [14, 5], [15, 5]], chemin: [11, 0] },
};

/** Coins des blocs d'eau de TilesetWater et case de leur rive unie (la couleur à effacer). */
export const RIVES = {
  sable: { bloc: [0, 0] as Case, fond: [0, 5] as Case },
  herbe: { bloc: [0, 6] as Case, fond: [0, 11] as Case },
  glace: { bloc: [13, 0] as Case, fond: [13, 5] as Case },
};

/** Les 47 raccords d'un bloc : masque des voisins semblables (N=1, E=2, S=4, O=8, NE=16, SE=32, SO=64, NO=128) vers sa case. */
export const RACCORDS: Record<number, Case> = {
  0: [3, 3], 1: [3, 2], 2: [0, 3], 3: [4, 3], 4: [3, 0], 5: [3, 1], 6: [4, 0], 7: [4, 4], 8: [2, 3], 9: [7, 3], 10: [1, 3], 11: [8, 3], 12: [7, 0], 13: [7, 4], 14: [8, 0], 15: [8, 4],
  19: [0, 2], 23: [4, 1], 27: [6, 3], 31: [9, 3], 38: [0, 0], 39: [4, 2], 46: [6, 0], 47: [9, 2], 55: [0, 1], 63: [6, 4], 76: [2, 0], 77: [7, 2], 78: [5, 0], 79: [10, 2], 95: [9, 1],
  110: [1, 0], 111: [8, 2], 127: [6, 2], 137: [2, 2], 139: [5, 3], 141: [7, 1], 143: [10, 3], 155: [1, 2], 159: [8, 1], 175: [9, 0], 191: [6, 1], 205: [2, 1], 207: [5, 4], 223: [5, 1], 239: [5, 2], 255: [1, 1],
};

/** Case du bloc qui raccorde la case (x, y) à ses voisines de même terrain. */
export function raccord(x: number, y: number, meme: (x: number, y: number) => boolean): Case {
  const n = meme(x, y - 1), e = meme(x + 1, y), s = meme(x, y + 1), o = meme(x - 1, y);
  const m = +n | (+e << 1) | (+s << 2) | (+o << 3) | (+(n && e && meme(x + 1, y - 1)) << 4) | (+(s && e && meme(x + 1, y + 1)) << 5)
    | (+(s && o && meme(x - 1, y + 1)) << 6) | (+(n && o && meme(x - 1, y - 1)) << 7);
  return RACCORDS[m];
}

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
const groupe = (c: number, r: number) => m("nature", c, r, 4, 3, [0, 2, 4, 1]);
const geant = (c: number) => m("nature", c, 18, 3, 3, [1, 2, 1, 1]);
const maison = (c: number, r: number, w: number) => m("house", c, r, w, 3, [0, 1, w, 2]);
const pierre = (c: number, r: number) => m("nature", c, r, 1, 1, [0, 0, 1, 1]);
const fleur = (c: number, r: number) => m("nature", c, r, 1, 1);
const detail = (c: number, r: number) => m("detail", c, r, 1, 1);

export const MODELES = {
  sapin: arbre(2, 0),
  chene: arbre(0, 0),
  tortueux: arbre(6, 0),
  arbreRond: arbre(16, 0),
  arbrePale: arbre(18, 0),
  arbreRose: arbre(14, 0),
  sapinGivre: arbre(8, 0),
  sapinNeige: arbre(10, 0),
  arbreMort: arbre(4, 0),
  grandSapin: groupe(0, 2),
  grandChene: groupe(4, 2),
  grandBlanc: groupe(8, 2),
  grandRond: groupe(16, 2),
  sapinsNeige: groupe(8, 5),
  geantRose: geant(0),
  geantVert: geant(3),
  geantBlanc: geant(6),
  geantOrange: geant(9),
  rocher: m("nature", 15, 10, 2, 2, [0, 0, 2, 2]),
  rocherGris: m("nature", 15, 14, 2, 2, [0, 0, 2, 2]),
  massif: m("nature", 17, 10, 4, 3, [0, 1, 4, 2]),
  massifGris: m("nature", 17, 14, 4, 3, [0, 1, 4, 2]),
  aiguille: m("nature", 21, 10, 2, 3, [0, 1, 2, 2]),
  aiguilleGrise: m("nature", 21, 14, 2, 3, [0, 1, 2, 2]),
  bouleBlanche: m("nature", 2, 12, 2, 2, [0, 0, 2, 2]),
  caillou: pierre(18, 13),
  cailloux: pierre(18, 17),
  rocherNeige: pierre(4, 12),
  bouleNeige: pierre(5, 12),
  souche: pierre(4, 8),
  grosseSouche: m("nature", 2, 8, 2, 2, [0, 0, 2, 2]),
  minerai: pierre(4, 14),
  mineraiBleu: pierre(4, 15),
  geode: m("nature", 9, 14, 2, 2, [0, 0, 2, 2]),
  cristal: pierre(1, 14),
  cristalRose: pierre(2, 14),
  bambou: m("nature", 11, 8, 1, 3, [0, 2, 1, 1]),
  buisson: pierre(1, 10),
  buissonFeuillu: pierre(0, 10),
  buissonTouffu: pierre(2, 10),
  tournesol: fleur(0, 11),
  marguerite: fleur(6, 11),
  tulipe: fleur(3, 11),
  herbes: fleur(4, 10),
  fougere: fleur(5, 10),
  touffe: fleur(3, 10),
  feuillage: fleur(8, 10),
  semis: fleur(7, 11),
  herbeFine: detail(0, 2),
  pousse: detail(6, 2),
  fleurette: detail(5, 2),
  trefle: detail(7, 2),
  herbeNeige: detail(0, 3),
  osselets: detail(14, 0),
  crane: detail(13, 0),
  gravats: detail(1, 0),
  brindille: detail(6, 0),
  maisonOrange: maison(0, 0, 4),
  maisonBeige: maison(4, 0, 4),
  maisonRouge: maison(12, 0, 4),
  maisonMarchand: maison(29, 0, 4),
  boutique: maison(16, 0, 3),
  cabane: maison(26, 0, 3),
  igloo: maison(0, 11, 3),
  grandIgloo: maison(6, 11, 3),
  porteClose: m("house", 2, 3, 1, 1, [0, 0, 1, 1]),
  colonne: m("house", 0, 15, 1, 3, [0, 2, 1, 1]),
  pilier: m("house", 7, 17, 1, 2, [0, 1, 1, 1]),
  statueGeante: m("house", 1, 15, 2, 3, [0, 1, 2, 2]),
  statueOrbe: m("house", 3, 15, 2, 2, [0, 1, 2, 1]),
  statueGrenouille: m("house", 3, 17, 2, 2, [0, 1, 2, 1]),
  statueGuerrier: m("house", 5, 17, 2, 2, [0, 1, 2, 1]),
  torii: m("house", 0, 5, 3, 2),
  cloture: m("house", 12, 7, 1, 1, [0, 0, 1, 1]),
  piquet: m("house", 14, 6, 1, 1, [0, 0, 1, 1]),
  tonneau: m("element", 1, 0, 1, 1, [0, 0, 1, 1]),
  caisse: m("element", 3, 1, 1, 1, [0, 0, 1, 1]),
  panneau: m("element", 0, 2, 1, 1, [0, 0, 1, 1]),
  pot: m("element", 0, 10, 1, 1, [0, 0, 1, 1]),
  fleurEnPot: m("element", 0, 7, 1, 2, [0, 1, 1, 1]),
  foin: m("element", 12, 4, 1, 2, [0, 1, 1, 1]),
  filet: m("element", 11, 2, 3, 2, [0, 1, 3, 1]),
  nenuphar: m("water", 11, 3, 1, 1),
  barque: m("water", 26, 0, 2, 1),
  navire: m("barque", 0, 0, 5, 2, [0, 0, 5, 2]),
} satisfies Record<string, Modele>;

export type NomModele = keyof typeof MODELES;
