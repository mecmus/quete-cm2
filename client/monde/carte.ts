/** La carte du monde, construite par code (96 x 72 tuiles). Aucune dépendance à Phaser : elle se teste seule. */
import type { Zone } from "../../shared/contract";
import { QUETES } from "../../shared/quetes";
import { EAU, eau, MODELES, SOLS, sol, type NomModele } from "./tuiles";

export const L = 96, H = 72, TUILE = 16;
export type Point = { x: number; y: number };
export type Objet = Point & { nom: NomModele };
export type Personnage = Point & { pnj: string; nom: string; zone: Zone; boss: boolean; w: number; h: number; quetes: string[] };
export type Carte = {
  sols: number[];
  /** 1 = infranchissable (décor, eau, personnage). Les buissons sont comptés à part. */
  murs: Uint8Array;
  objets: Objet[];
  buissons: Point[];
  personnages: Personnage[];
  monstres: (Point & { zone: Zone })[];
  depart: Point;
  /** Case devant la porte de la boutique. */
  boutique: Point;
};

export const idx = (x: number, y: number) => y * L + x;
export const dedans = (x: number, y: number) => x >= 0 && y >= 0 && x < L && y < H;

/** Région d'une case. Les frontières ondulent un peu pour ne pas paraître tirées à la règle. */
export function zoneDe(x: number, y: number): Zone {
  const vague = Math.round(Math.sin(x * 0.7) + Math.sin(y * 0.9));
  if (x + vague >= 31 && x + vague <= 65 && y + vague >= 23 && y + vague <= 48) return "village";
  const dx = (x + vague - 48) / 48, dy = (y + vague - 36) / 36;
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? "foret" : "ruines";
  return dy < 0 ? "montagne" : "port";
}

const DEPART: Point = { x: 48, y: 38 };
const HUBS: Record<Zone, Point> = { village: DEPART, foret: { x: 24, y: 36 }, montagne: { x: 48, y: 16 }, ruines: { x: 72, y: 36 }, port: { x: 48, y: 54 } };

/** Case (en haut à gauche) de chaque personnage, par clé `pnj`. */
export const PLACES: Record<string, [number, number]> = {
  OldMan: [44, 36], OldWoman: [53, 36], TenguRed: [47, 26],
  Monk: [24, 30], Shaman: [16, 24], Hunter: [20, 44], EggGirl: [12, 34], Villager2: [26, 50], Master: [8, 22], GiantBamboo: [7, 45],
  Eskimo: [42, 18], Woman: [54, 18], NinjaBlue: [33, 17], Villager3: [62, 17], MaskFrog: [28, 11], Sultan: [39, 10],
  NinjaDark: [57, 10], Villager: [68, 11], RobotGreen: [24, 4], Inspector: [72, 4], Cavegirl: [36, 4], GiantBlueSamurai: [47, 5],
  Noble: [70, 30], Princess: [78, 26], Villager4: [78, 46], Child: [70, 45], Knight: [84, 31], KnightGold: [84, 42], GiantRacoonGold: [89, 35],
  Boy: [42, 52], SamuraiBlue: [56, 53], LionBoy: [34, 57], NinjaGreen: [62, 60], NinjaYellow: [40, 61], GiantFrog: [53, 59],
};

/** Suite de nombres pseudo-aléatoires : la carte est la même à chaque partie. */
function hasard(graine: number) {
  return () => {
    graine = (graine + 0x6d2b79f5) | 0;
    let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Décor semé dans chaque région : nombre d'essais et modèles. */
const SEMIS: Record<Zone, [number, NomModele[]][]> = {
  village: [[60, ["tournesol", "marguerite", "tulipe", "herbes"]], [14, ["arbreRond", "chene", "arbreRose"]]],
  foret: [[25, ["grandSapin"]], [330, ["sapin", "sapin", "sapin", "chene"]], [50, ["souche", "herbes", "tulipe"]]],
  montagne: [[170, ["sapinNeige", "sapinGivre"]], [40, ["rocherGris"]], [70, ["rocherNeige", "bouleNeige"]]],
  ruines: [[28, ["colonne", "pilier"]], [12, ["statueGeante", "statueOrbe", "statueGuerrier"]], [45, ["rocher", "arbreMort"]], [60, ["caillou"]]],
  port: [[45, ["bambou"]], [30, ["tonneau", "caisse", "cailloux"]], [30, ["arbreRond"]], [20, ["herbes"]]],
};

/** Décor posé à la main : ce qui donne son caractère à chaque lieu. */
const POSES: [NomModele, number, number][] = [
  ["maisonOrange", 35, 26], ["maisonRouge", 57, 26], ["maisonBeige", 34, 41], ["maisonSombre", 58, 41], ["cabane", 40, 42], ["maisonOrange", 53, 43],
  ["boutique", 39, 30], ["panneau", 38, 34], ["tonneau", 38, 31], ["caisse", 43, 32], ["statueGrenouille", 55, 31],
  ["cabane", 17, 19], ["panneau", 27, 34],
  ["igloo", 44, 9], ["grandIgloo", 51, 9], ["igloo", 31, 6], ["panneau", 51, 20],
  ["statueGeante", 74, 31], ["statueOrbe", 81, 37], ["colonne", 73, 39], ["colonne", 75, 39], ["colonne", 80, 39], ["statueGuerrier", 87, 33], ["statueGuerrier", 87, 39],
  ["cabane", 36, 49], ["maisonBeige", 59, 49], ["caisse", 44, 63], ["tonneau", 45, 63], ["tonneau", 51, 64], ["panneau", 51, 52],
  ["barque", 42, 68], ["barque", 53, 69], ["nenuphar", 11, 54], ["nenuphar", 13, 55],
];

/** Étendues d'eau : x, y, largeur, hauteur, bloc 3 x 3 de la planche d'eau. La mer déborde de la carte. */
const EAUX: [number, number, number, number, number, number][] = [
  [-2, 66, 100, 10, 0, 0], // la mer
  [9, 52, 8, 6, 0, 6], // l'étang de la forêt
  [27, 16, 4, 4, 13, 0], [63, 6, 4, 4, 13, 0], // lacs gelés
  [84, 49, 6, 4, 0, 0], // l'oasis
  [56, 29, 4, 3, 0, 6], // la mare du village
];
/** Le ponton, seule façon de s'avancer sur la mer. */
const PONTON = { x: 46, y: 63, w: 3, h: 8 };

export function construireCarte(): Carte {
  const r = hasard(2026);
  const sols = new Array<number>(L * H);
  const murs = new Uint8Array(L * H);
  const reserve = new Uint8Array(L * H); // chemins et clairières : aucun décor semé
  const chemin = new Uint8Array(L * H);
  const occupe = new Uint8Array(L * H); // évite de superposer deux décors

  const marquer = (grille: Uint8Array, x: number, y: number, w: number, h: number) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (dedans(i, j)) grille[idx(i, j)] = 1;
  };
  /** Chemin large de 3 cases, d'abord à l'horizontale puis à la verticale. */
  const tracer = (a: Point, b: Point) => {
    for (const g of [chemin, reserve]) {
      marquer(g, Math.min(a.x, b.x) - 1, a.y - 1, Math.abs(a.x - b.x) + 3, 3);
      marquer(g, b.x - 1, Math.min(a.y, b.y) - 1, 3, Math.abs(a.y - b.y) + 3);
    }
  };

  const personnages = new Map<string, Personnage>();
  for (const q of QUETES) {
    // Le coffre d'un trésor n'est pas un personnage : les zones secrètes restent à dessiner.
    if (q.tresor) continue;
    let p = personnages.get(q.pnj);
    if (!p) {
      const [x, y] = PLACES[q.pnj];
      const boss = q.gardien === true;
      p = { pnj: q.pnj, nom: q.pnjNom, zone: q.zone, boss, x, y, w: boss ? 3 : 1, h: boss ? 2 : 1, quetes: [] };
      personnages.set(q.pnj, p);
    }
    p.quetes.push(q.id);
  }

  for (const z of ["foret", "montagne", "ruines", "port"] as const) tracer(DEPART, HUBS[z]);
  for (const p of personnages.values()) {
    const devant = { x: p.x + (p.boss ? 1 : 0), y: p.y + p.h + 1 };
    tracer(HUBS[p.zone], devant);
    marquer(reserve, p.x - 2, p.y - (p.boss ? 3 : 2), p.w + 4, p.h + (p.boss ? 6 : 5));
  }
  marquer(chemin, 43, 33, 11, 9); // la place du village
  marquer(reserve, 43, 33, 11, 9);
  marquer(chemin, 39, 33, 6, 2); // devant la boutique
  marquer(reserve, 39, 33, 6, 2);

  // Sols
  const autour = (grille: Uint8Array, x: number, y: number) => !dedans(x, y) || grille[idx(x, y)] === 1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++) {
      const s = SOLS[zoneDe(x, y)];
      if (chemin[idx(x, y)]) {
        const cx = !autour(chemin, x - 1, y) ? 0 : !autour(chemin, x + 1, y) ? 2 : 1;
        const cy = !autour(chemin, x, y - 1) ? 0 : !autour(chemin, x, y + 1) ? 2 : 1;
        sols[idx(x, y)] = sol(s.chemin[0] + cx, s.chemin[1] + cy);
      } else sols[idx(x, y)] = r() < 0.09 ? s.decor[Math.floor(r() * s.decor.length)] : s.uni;
    }

  // Eaux
  for (const [ex, ey, w, h, c, l] of EAUX)
    for (let y = Math.max(0, ey); y < Math.min(H, ey + h); y++)
      for (let x = Math.max(0, ex); x < Math.min(L, ex + w); x++) {
        if (chemin[idx(x, y)]) continue;
        sols[idx(x, y)] = eau(c + (x === ex ? 0 : x === ex + w - 1 ? 2 : 1), l + (y === ey ? 0 : y === ey + h - 1 ? 2 : 1));
        murs[idx(x, y)] = 1;
        occupe[idx(x, y)] = 1;
      }
  for (let y = PONTON.y; y < PONTON.y + PONTON.h; y++)
    for (let x = PONTON.x; x < PONTON.x + PONTON.w; x++) {
      sols[idx(x, y)] = eau(x - PONTON.x, y === PONTON.y + PONTON.h - 1 ? 14 : 13);
      murs[idx(x, y)] = 0;
      reserve[idx(x, y)] = occupe[idx(x, y)] = 1;
    }

  for (const p of personnages.values()) {
    marquer(murs, p.x, p.y, p.w, p.h);
    marquer(occupe, p.x - 1, p.y - 1, p.w + 2, p.h + 2);
  }

  const objets: Objet[] = [];
  const poser = (nom: NomModele, x: number, y: number) => {
    const m = MODELES[nom];
    objets.push({ nom, x, y });
    marquer(occupe, x, y, m.w, m.h);
    if (m.solide) marquer(murs, x + m.solide[0], y + m.solide[1], m.solide[2], m.solide[3]);
  };
  const libre = (grille: Uint8Array, x: number, y: number, w: number, h: number) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (dedans(i, j) && grille[idx(i, j)]) return false;
    return true;
  };
  for (const [nom, x, y] of POSES) poser(nom, x, y);

  // Lisière dense tout autour (la mer ferme le sud)
  const LISIERE: Record<Zone, NomModele> = { village: "chene", foret: "sapin", montagne: "sapinNeige", ruines: "rocher", port: "arbreRond" };
  for (let y = 0; y < H - 6; y += 2)
    for (let x = 0; x < L; x += 2)
      if ((x < 2 || x >= L - 2 || y < 2) && libre(occupe, x, y, 2, 2)) poser(LISIERE[zoneDe(x, y)], x, y);

  for (const zone of Object.keys(SEMIS) as Zone[])
    for (const [nombre, modeles] of SEMIS[zone])
      for (let n = 0, essais = 0; n < nombre && essais < nombre * 30; essais++) {
        const x = Math.floor(r() * L), y = Math.floor(r() * H);
        const nom = modeles[Math.floor(r() * modeles.length)];
        const m = MODELES[nom];
        if (zoneDe(x, y) !== zone || x + m.w > L || y + m.h > H || !libre(occupe, x, y, m.w, m.h) || !libre(reserve, x, y, m.w, m.h)) continue;
        poser(nom, x, y);
        n++;
      }

  // Buissons à couper : au bord des chemins
  const buissons: Point[] = [];
  for (let essais = 0; buissons.length < 90 && essais < 20000; essais++) {
    const x = 2 + Math.floor(r() * (L - 4)), y = 2 + Math.floor(r() * (H - 4));
    const i = idx(x, y);
    const borde = [i - 1, i + 1, i - L, i + L].some((j) => chemin[j]);
    if (chemin[i] || occupe[i] || !borde) continue;
    occupe[i] = 1;
    buissons.push({ x, y });
  }

  const monstres: Carte["monstres"] = [];
  for (const zone of ["foret", "montagne", "ruines", "port"] as const)
    for (let n = 0, essais = 0; n < 5 && essais < 20000; essais++) {
      const x = 2 + Math.floor(r() * (L - 4)), y = 2 + Math.floor(r() * (H - 4));
      if (zoneDe(x, y) !== zone || !chemin[idx(x, y)] || Math.hypot(x - HUBS[zone].x, y - HUBS[zone].y) < 6) continue;
      // loin des personnages et des autres monstres
      if ([...personnages.values()].some((p) => Math.hypot(p.x - x, p.y - y) < 4) || monstres.some((o) => Math.hypot(o.x - x, o.y - y) < 5)) continue;
      monstres.push({ x, y, zone });
      n++;
    }

  return { sols, murs, objets, buissons, personnages: [...personnages.values()], monstres, depart: DEPART, boutique: { x: 40, y: 33 } };
}

export const estEau = (tuile: number) => tuile >= EAU;

/** Cases atteignables à pied depuis le départ, buissons comptés comme des murs. */
export function atteignables(c: Carte): Set<number> {
  const bloque = new Uint8Array(c.murs);
  for (const b of c.buissons) bloque[idx(b.x, b.y)] = 1;
  const vus = new Set([idx(c.depart.x, c.depart.y)]);
  const file = [c.depart];
  for (const p of file)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = p.x + dx, y = p.y + dy;
      if (!dedans(x, y) || bloque[idx(x, y)] || vus.has(idx(x, y))) continue;
      vus.add(idx(x, y));
      file.push({ x, y });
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
