/** La végétation et les détails, semés en bosquets : jamais des rangées, jamais deux fois la même masse. */
import type { Zone } from "../../shared/contract";
import { dedans, H, idx, L, type Point, zoneDe } from "./geo";
import { MODELES, type NomModele } from "./tuiles";

export type Objet = Point & { nom: NomModele; dx: number; dy: number };
type Essence = NomModele[];

type Region = {
  /** Nombre de bosquets et leurs essences. */
  bosquets: [number, Essence[]];
  /** Petites choses autour des bosquets puis semées au hasard. */
  lisiere: Essence;
  semis: Essence;
  nombre: number;
  /** Ce qui ferme le bord de la carte. */
  bord: Essence;
};

const REGIONS: Record<Zone, Region> = {
  village: {
    bosquets: [9, [["geantVert", "arbreRond", "chene"], ["geantRose", "arbreRose", "arbreRond"], ["grandRond", "arbrePale", "chene"]]],
    lisiere: ["herbes", "marguerite", "tulipe", "tournesol", "buisson"],
    semis: ["marguerite", "tulipe", "herbeFine", "pousse", "fleurette", "trefle", "herbeFine", "touffe"],
    nombre: 110, bord: ["chene", "arbreRond", "grandChene", "geantVert"],
  },
  foret: {
    bosquets: [46, [["grandSapin", "sapin", "sapin"], ["sapin", "chene", "tortueux"], ["grandChene", "sapin", "chene"], ["geantVert", "sapin", "sapin"]]],
    lisiere: ["fougere", "touffe", "feuillage", "souche", "buisson", "herbes"],
    semis: ["herbeFine", "pousse", "trefle", "feuillage", "fougere", "herbeFine", "semis", "brindille"],
    nombre: 360, bord: ["sapin", "sapin", "grandSapin", "chene"],
  },
  montagne: {
    bosquets: [26, [["sapinNeige", "sapinGivre", "sapinsNeige"], ["sapinNeige", "geantBlanc", "bouleBlanche"], ["rocherGris", "massifGris", "aiguilleGrise"], ["sapinGivre", "grandBlanc", "rocherGris"]]],
    lisiere: ["rocherNeige", "bouleNeige", "herbeNeige"],
    semis: ["herbeNeige", "bouleNeige", "rocherNeige", "herbeNeige"],
    nombre: 90, bord: ["sapinNeige", "sapinGivre", "sapinsNeige"],
  },
  ruines: {
    bosquets: [22, [["rocher", "massif", "caillou"], ["arbreMort", "caillou", "rocher"], ["aiguille", "rocher", "caillou"], ["geantOrange", "arbreMort", "pilier"], ["colonne", "pilier", "caillou"]]],
    lisiere: ["caillou", "gravats", "brindille", "osselets"],
    semis: ["gravats", "brindille", "gravats", "osselets", "crane", "caillou"],
    nombre: 210, bord: ["rocher", "massif", "aiguille", "arbreMort"],
  },
  port: {
    bosquets: [16, [["bambou", "bambou", "arbrePale"], ["arbreRond", "geantVert", "arbrePale"], ["bambou", "bambou", "bambou"]]],
    lisiere: ["herbes", "touffe", "cailloux", "caillou"],
    semis: ["gravats", "herbes", "cailloux", "touffe", "gravats"],
    nombre: 90, bord: ["arbreRond", "bambou", "arbrePale", "bambou"],
  },
};

type Terrain = {
  r: () => number; murs: Uint8Array; occupe: Uint8Array; reserve: Uint8Array; chemin: Uint8Array; sols: number[];
  personnages: (Point & { w: number; h: number })[]; objets: Objet[];
  poser(nom: NomModele, x: number, y: number, dx?: number, dy?: number): void;
};

/** Sème le décor et rend les buissons à couper. */
export function semer({ r, murs, occupe, reserve, chemin, sols, poser }: Terrain): Point[] {
  const choisir = <T>(l: T[]) => l[Math.floor(r() * l.length)];
  const jitter = () => Math.floor(r() * 11) - 5;

  /**
   * Un arbre tient si sa souche est libre et si son feuillage ne cache ni chemin ni personnage.
   * Les feuillages peuvent se recouvrir entre eux : c'est ce qui fait une forêt.
   */
  const tient = (nom: NomModele, x: number, y: number, feuillageLibre = true) => {
    const m = MODELES[nom];
    const [sx, sy, sw, sh] = m.solide ?? [0, 0, m.w, m.h];
    for (let j = 0; j < m.h; j++)
      for (let i = 0; i < m.w; i++) {
        if (!dedans(x + i, y + j)) return false;
        const k = idx(x + i, y + j);
        const souche = i >= sx && i < sx + sw && j >= sy && j < sy + sh;
        if (souche && (occupe[k] || reserve[k])) return false;
        if (feuillageLibre && chemin[k]) return false;
      }
    return true;
  };
  const planter = (nom: NomModele, x: number, y: number, libre = true) => {
    if (!tient(nom, x, y, libre)) return false;
    poser(nom, x, y, jitter(), MODELES[nom].solide ? Math.floor(r() * 4) - 2 : 0);
    return true;
  };

  // La clairière secrète est ceinte d'arbres si serrés qu'on ne devine rien.
  for (let y = 57; y < 65; y++)
    for (let x = 1 + (y % 2); x < 13; x += 2) if (murs[idx(x, y)] && !occupe[idx(x, y)]) poser(choisir(["sapin", "sapin", "chene"]), Math.min(x, 11), y - 1, jitter(), jitter());

  // Le bord de la carte : une lisière irrégulière (la mer ferme le sud).
  for (let y = -1; y < H - 6; y += 1)
    for (let x = 0; x < L; x += 1) {
      const profondeur = 2 + Math.round(Math.sin(x * 0.5) + Math.sin(y * 0.6));
      if (x >= profondeur && x < L - 1 - profondeur && y >= profondeur - 1) continue;
      const nom = choisir(REGIONS[zoneDe(x, Math.max(0, y))].bord);
      if (y >= 0) planter(nom, x, y);
    }

  for (const zone of Object.keys(REGIONS) as Zone[]) {
    const { bosquets: [n, essences] } = REGIONS[zone];
    for (let b = 0, essais = 0; b < n && essais < n * 40; essais++) {
      const cx = 2 + Math.floor(r() * (L - 4)), cy = 2 + Math.floor(r() * (H - 8));
      if (zoneDe(cx, cy) !== zone || reserve[idx(cx, cy)] || occupe[idx(cx, cy)]) continue;
      const essence = choisir(essences);
      const rayon = 2 + r() * (zone === "village" ? 1.2 : 2.6);
      let plantes = 0;
      for (let k = 0; k < rayon * rayon * 2.6; k++) {
        const a = r() * 7, d = Math.sqrt(r()) * rayon;
        const x = Math.round(cx + Math.cos(a) * d * 1.3), y = Math.round(cy + Math.sin(a) * d);
        if (zoneDe(x, y) === zone && planter(choisir(essence), x, y)) plantes++;
      }
      if (!plantes) continue;
      b++;
      for (let k = 0; k < 9; k++) {
        const a = r() * 7, d = rayon + 0.5 + r() * 1.5;
        const x = Math.round(cx + Math.cos(a) * d * 1.3), y = Math.round(cy + Math.sin(a) * d);
        const nom = choisir(REGIONS[zone].lisiere);
        if (dedans(x, y) && zoneDe(x, y) === zone && !sols[idx(x, y)]) planter(nom, x, y);
      }
    }
  }

  // Les détails du sol, en petites touffes. Rien de tout cela n'arrête le héros.
  for (const zone of Object.keys(REGIONS) as Zone[]) {
    const { semis, nombre } = REGIONS[zone];
    for (let n = 0, essais = 0; n < nombre && essais < nombre * 30; essais++) {
      const x = Math.floor(r() * L), y = Math.floor(r() * H);
      if (zoneDe(x, y) !== zone) continue;
      const nom = choisir(semis);
      if (MODELES[nom].solide) {
        if (!reserve[idx(x, y)] && planter(nom, x, y)) n++;
        continue;
      }
      for (let k = 0; k < 3; k++) {
        const i = x + Math.floor(r() * 3) - 1, j = y + Math.floor(r() * 3) - 1;
        if (!dedans(i, j) || sols[idx(i, j)] || occupe[idx(i, j)]) continue;
        poser(k ? choisir(semis.filter((s) => !MODELES[s].solide)) : nom, i, j, jitter(), jitter());
        n++;
      }
    }
  }

  // Les jardins devant les maisons du village : fleurs en massifs et bouts de clôture.
  for (const [x, y, w] of [[33, 30, 2], [40, 27, 2], [55, 26, 2], [62, 30, 3], [31, 44, 3], [39, 40, 3], [55, 44, 3], [62, 39, 3], [41, 45, 4], [52, 45, 4]]) {
    for (let i = x; i < x + w; i++) {
      for (let j = y; j < y + 2; j++) if (!sols[idx(i, j)] && !occupe[idx(i, j)]) poser(choisir(["tulipe", "marguerite", "tournesol"]), i, j, 0, j === y ? 0 : -3);
      const k = idx(i, y + 2);
      if (!chemin[k] && !occupe[k] && !reserve[k] && !sols[k]) poser(i === x || i === x + w - 1 ? "piquet" : "cloture", i, y + 2);
    }
  }

  // Buissons à couper : de petits massifs au bord des chemins, jamais en rangée.
  const buissons: Point[] = [];
  const convient = (i: number) => !(chemin[i] || occupe[i] || reserve[i] || murs[i] || sols[i]);
  for (let essais = 0; buissons.length < 90 && essais < 30000; essais++) {
    const x = 2 + Math.floor(r() * (L - 4)), y = 2 + Math.floor(r() * (H - 4));
    const i = idx(x, y);
    if (!convient(i) || ![i - 1, i + 1, i - L, i + L].some((j) => chemin[j]) || buissons.some((b) => Math.abs(b.x - x) + Math.abs(b.y - y) < 5)) continue;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 1]].slice(0, 1 + Math.floor(r() * 4))) {
      const k = idx(x + dx, y + dy);
      if (!convient(k)) continue;
      occupe[k] = 1;
      buissons.push({ x: x + dx, y: y + dy });
    }
  }
  return buissons;
}
