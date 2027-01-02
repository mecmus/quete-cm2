/** Ce qui est posé à un endroit précis : personnages, maisons, zones secrètes et décor remarquable. */
import type { Zone } from "../../shared/contract";
import type { Domaine, Outil } from "../../shared/professeurs";
import type { Point, Rect } from "./geo";
import type { NomModele } from "./tuiles";

export const DEPART: Point = { x: 48, y: 38 };
export const HUBS: Record<Zone, Point> = { village: DEPART, foret: { x: 24, y: 36 }, montagne: { x: 48, y: 16 }, ruines: { x: 72, y: 36 }, port: { x: 48, y: 54 } };

/** Case (en haut à gauche) de chaque personnage, par clé `pnj`. */
export const PLACES: Record<string, [number, number]> = {
  OldMan: [44, 36], OldWoman: [53, 36], TenguRed: [47, 26],
  Monk: [24, 30], Shaman: [16, 24], Hunter: [20, 44], EggGirl: [12, 34], Villager2: [26, 50], Master: [8, 22], GiantBamboo: [7, 45],
  Eskimo: [42, 18], Woman: [54, 18], NinjaBlue: [33, 17], Villager3: [62, 17], MaskFrog: [28, 11], Sultan: [39, 10],
  NinjaDark: [57, 10], Villager: [68, 11], RobotGreen: [24, 4], Inspector: [72, 4], Cavegirl: [36, 4], GiantBlueSamurai: [47, 5],
  Noble: [70, 30], Princess: [78, 26], Villager4: [78, 46], Child: [70, 45], Knight: [84, 31], KnightGold: [84, 42], GiantRacoonGold: [89, 35],
  EggBoy: [9, 30], Monkey: [18, 52], NinjaEskimo: [60, 13], Cavegirl2: [77, 9], FighterWhite: [22, 14],
  Boy: [42, 52], SamuraiBlue: [56, 53], LionBoy: [34, 57], NinjaGreen: [62, 60], NinjaYellow: [40, 61], GiantFrog: [53, 59],
};

/** Les maisons des professeurs : coin haut gauche. La porte est toujours sur la deuxième colonne, en bas. */
export const MAISONS: { domaine: Domaine; modele: NomModele; x: number; y: number }[] = [
  { domaine: "conjugaison", modele: "maisonOrange", x: 35, y: 26 },
  { domaine: "orthographe", modele: "maisonRouge", x: 57, y: 26 },
  { domaine: "calcul", modele: "maisonBeige", x: 34, y: 41 },
  { domaine: "geometrie", modele: "maisonMarchand", x: 58, y: 41 },
  { domaine: "grammaire", modele: "cabane", x: 16, y: 29 },
  { domaine: "fractions", modele: "grandIgloo", x: 50, y: 11 },
  { domaine: "histoire", modele: "maisonBeige", x: 67, y: 38 },
  { domaine: "anglais", modele: "maisonRouge", x: 52, y: 47 },
];

export type IdObstacle = "tronc" | "rocher" | "mur" | "barque";
export type Obstacle = Rect & { id: IdObstacle; outil: Outil };
export type IdSecret = "clairiere" | "mine" | "crypte" | "ile";
export type Secret = {
  id: IdSecret; nom: string; zone: Zone; outil: Outil;
  /** Clé `pnj` des quêtes au trésor. */
  tresor: string;
  coffre: Point;
  /** Intérieur : ce que l'obstacle protège. */
  dedans: Rect;
};

export const SECRETS: Secret[] = [
  { id: "clairiere", nom: "La clairière secrète", zone: "foret", outil: "hache", tresor: "Tresor-foret", coffre: { x: 5, y: 61 }, dedans: { x: 4, y: 60, w: 7, h: 4 } },
  { id: "mine", nom: "La mine oubliée", zone: "montagne", outil: "pioche", tresor: "Tresor-montagne", coffre: { x: 14, y: 5 }, dedans: { x: 10, y: 4, w: 9, h: 6 } },
  { id: "crypte", nom: "La crypte des ruines", zone: "ruines", outil: "marteau", tresor: "Tresor-ruines", coffre: { x: 89, y: 60 }, dedans: { x: 82, y: 57, w: 10, h: 7 } },
  { id: "ile", nom: "L'île au trésor", zone: "port", outil: "rame", tresor: "Tresor-port", coffre: { x: 72, y: 60 }, dedans: { x: 69, y: 59, w: 6, h: 7 } },
];

/**
 * La mine et la crypte ne sont pas des rectangles : leur plan, case par case, depuis deux cases au-dessus et à gauche
 * de `dedans`. « # » : paroi, « . » : sol, espace : rien de changé (dehors, ou le passage).
 */
const PLANS: Partial<Record<IdSecret, string[]>> = {
  mine: [
    "    #####    ",
    "  ########## ",
    " ###....#####",
    "###......####",
    "##.........##",
    "##.........##",
    " ##.......###",
    "###......### ",
    " ####  ##### ",
    "   ##  ###   ",
  ],
  crypte: [
    "   ###  ###   ",
    " ############ ",
    " ###..##..### ",
    "###........###",
    "  ..........##",
    "  ..........##",
    "###........###",
    "####......####",
    " ###..##..### ",
    " ############ ",
    "    ##  ##    ",
  ],
};

/** Les cases d'un lieu secret : son sol et son enceinte. La clairière et l'île restent des rectangles. */
export function plan(s: Secret): { x: number; y: number; sol: boolean }[] {
  const { x, y, w, h } = s.dedans;
  const lignes = PLANS[s.id] ?? Array.from({ length: h + 4 }, (_, j) => Array.from({ length: w + 4 }, (_, i) => (i >= 2 && j >= 2 && i < w + 2 && j < h + 2 ? "." : "#")).join(""));
  return lignes.flatMap((l, j) => [...l].flatMap((c, i) => (c === " " ? [] : [{ x: x - 2 + i, y: y - 2 + j, sol: c === "." }])));
}

/** Les passages fermés, dans l'enceinte de chaque zone secrète. La barque n'est jamais retirée. */
export const OBSTACLES: Obstacle[] = [
  { id: "tronc", outil: "hache", x: 11, y: 61, w: 2, h: 2 },
  { id: "rocher", outil: "pioche", x: 13, y: 10, w: 2, h: 2 },
  { id: "mur", outil: "marteau", x: 80, y: 59, w: 2, h: 2 },
  { id: "barque", outil: "rame", x: 64, y: 63, w: 2, h: 1 },
  { id: "barque", outil: "rame", x: 67, y: 63, w: 2, h: 1 },
];

/** Les deux quais entre lesquels la barque fait la navette. */
export const QUAIS: [Point, Point] = [{ x: 63, y: 63 }, { x: 69, y: 63 }];

/** Étendues d'eau. La mer déborde de la carte. */
export const EAUX: (Rect & { rive: "sable" | "herbe" | "glace" })[] = [
  { x: 0, y: 66, w: 96, h: 6, rive: "sable" }, // la mer
  { x: 64, y: 56, w: 13, h: 10, rive: "sable" }, // la baie de l'île
  { x: 9, y: 50, w: 8, h: 6, rive: "herbe" }, // l'étang de la forêt
  { x: 27, y: 16, w: 4, h: 4, rive: "glace" }, { x: 63, y: 5, w: 5, h: 4, rive: "glace" },
  { x: 84, y: 48, w: 6, h: 5, rive: "sable" }, // l'oasis
  { x: 55, y: 29, w: 4, h: 3, rive: "herbe" }, // la mare du village
];
export const ILE: Rect = { x: 69, y: 59, w: 6, h: 6 };
/** Le ponton, seule façon de s'avancer sur la mer. */
export const PONTON: Rect = { x: 46, y: 63, w: 3, h: 8 };
export const PLACE: Rect = { x: 43, y: 33, w: 11, h: 9 };
/** La fontaine de la place : on en fait le tour. */
export const FONTAINE: Rect = { x: 47, y: 33, w: 3, h: 2 };

/** Falaises : rectangles infranchissables vus de dessus, dans la neige (gris) ou le sable (ocre). */
export const FALAISES: Rect[] = [
  { x: 21, y: 9, w: 4, h: 3 }, { x: 31, y: 2, w: 4, h: 5 }, { x: 40, y: 2, w: 5, h: 3 }, { x: 54, y: 2, w: 8, h: 3 }, { x: 76, y: 2, w: 7, h: 4 },
  { x: 74, y: 12, w: 5, h: 4 }, { x: 20, y: 19, w: 4, h: 3 },
  { x: 90, y: 22, w: 6, h: 6 }, { x: 74, y: 19, w: 5, h: 3 }, { x: 92, y: 40, w: 4, h: 7 }, { x: 62, y: 37, w: 3, h: 3 },
];

/** Décor posé à la main : ce qui donne son caractère à chaque lieu. */
export const POSES: [NomModele, number, number][] = [
  // le village : boutique, jardins, place
  ["boutique", 39, 30], ["panneau", 38, 34], ["tonneau", 38, 31], ["caisse", 43, 32], ["statueGrenouille", 55, 33],
  ["torii", 47, 22], ["fleurEnPot", 42, 33], ["fleurEnPot", 54, 33], ["fleurEnPot", 42, 40], ["fleurEnPot", 54, 40],
  ["pot", 44, 33], ["pot", 52, 33], ["fleurEnPot", 44, 39], ["fleurEnPot", 52, 39], ["tulipe", 45, 41], ["tulipe", 46, 41], ["marguerite", 50, 41], ["marguerite", 51, 41], ["foin", 62, 33], ["tonneau", 62, 44], ["caisse", 33, 44], ["pot", 39, 44], ["tonneau", 62, 28],
  // la forêt
  ["panneau", 27, 34], ["grosseSouche", 20, 31], ["panneau", 14, 61],
  // la montagne
  ["panneau", 51, 20], ["igloo", 44, 9], ["igloo", 31, 7], ["panneau", 16, 12],
  // les ruines
  ["statueGeante", 74, 31], ["statueOrbe", 81, 37], ["colonne", 73, 39], ["colonne", 75, 39], ["colonne", 80, 39], ["statueGuerrier", 87, 33], ["statueGuerrier", 87, 39],
  ["colonne", 78, 57], ["colonne", 78, 60], ["panneau", 78, 61],
  // le port
  ["cabane", 35, 50], ["filet", 38, 63], ["caisse", 44, 63], ["tonneau", 45, 63], ["tonneau", 51, 64], ["panneau", 51, 52], ["panneau", 61, 63], ["tonneau", 62, 64], ["caisse", 60, 64],
  ["navire", 38, 68], ["navire", 53, 69], ["nenuphar", 11, 52], ["nenuphar", 14, 53], ["nenuphar", 56, 30],
  // les trésors : ce qui entoure les coffres
  ["geantRose", 7, 59], ["minerai", 12, 4], ["mineraiBleu", 13, 4], ["geode", 16, 6], ["cristal", 17, 7], ["cristalRose", 11, 7], ["minerai", 15, 9], ["cristal", 11, 6],
  ["statueOrbe", 84, 57], ["statueOrbe", 88, 57], ["colonne", 84, 61], ["colonne", 89, 61], ["crane", 85, 62], ["osselets", 88, 63], ["gravats", 84, 58],
  ["geantVert", 72, 56], ["bambou", 74, 58], ["bambou", 69, 58], ["arbreRond", 69, 64], ["arbrePale", 73, 63], ["cailloux", 70, 61], ["cailloux", 74, 62], ["caisse", 74, 61], ["tonneau", 70, 59], ["herbes", 71, 63], ["touffe", 69, 61], ["fougere", 72, 64],
  // la clairière : des arbres en fleurs et un tapis de fleurs, qu'on ne voit nulle part ailleurs
  ["arbreRose", 2, 58], ["arbreRose", 10, 57], ["arbreRose", 1, 62], ["arbreRose", 5, 64], ["arbreRose", 9, 64],
  ...[[4, 60], [5, 60], [6, 60], [8, 60], [9, 60], [4, 61], [7, 61], [10, 60], [4, 62], [8, 62], [9, 62], [4, 63], [5, 63], [7, 63], [9, 63], [10, 63]]
    .map(([x, y], i): [NomModele, number, number] => [(["tulipe", "marguerite", "fleurette", "tournesol"] as const)[i % 4], x, y]),
  // les maisons sans professeur : porte close (posée après la maison, en bas, deuxième colonne)
  ["porteClose", 45, 11], ["porteClose", 32, 9], ["porteClose", 36, 52],
];

/** Les cheminées qui fument, en pixels. */
export const CHEMINEES: [number, number][] = [[36.2, 26.2], [58.2, 26.2], [35.2, 41.2], [59.2, 41.2], [17.4, 29.2], [68.2, 38.2], [53.2, 47.2], [40.2, 30.2]];
