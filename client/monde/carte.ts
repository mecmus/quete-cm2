/** La carte du monde, construite par code (96 x 72 tuiles). Aucune dépendance à Phaser : elle se teste seule. */
import type { Quest, Zone } from "../../shared/contract";
import type { Domaine } from "../../shared/professeurs";
import { QUETES } from "../../shared/quetes";
import { semer, type Objet } from "./decor";
import { dedans, H, hasard, idx, L, type Point, type Rect, zoneDe } from "./geo";
import { DEPART, EAUX, FALAISES, FONTAINE, HUBS, ILE, MAISONS, OBSTACLES, type Obstacle, PLACE, PLACES, PONTON, POSES, QUAIS, SECRETS } from "./lieux";
import { MODELES, type NomModele } from "./tuiles";

export * from "./geo";
export { PLACES } from "./lieux";
export type { Objet };

export type Personnage = Point & { pnj: string; nom: string; zone: Zone; boss: boolean; coffre: boolean; w: number; h: number; quetes: string[] };
export type Maison = Point & { domaine: Domaine; modele: NomModele; porte: Point };
export const SOL = { herbe: 0, chemin: 1, eau: 2, ponton: 3, place: 4, dalles: 5 } as const;
export type Carte = {
  /** Nature du sol de chaque case (voir SOL). */
  sols: number[];
  /** 1 = infranchissable (décor, eau, personnage). Buissons et obstacles sont comptés à part. */
  murs: Uint8Array;
  /** 1 = falaise. */
  falaises: Uint8Array;
  objets: Objet[];
  buissons: Point[];
  personnages: Personnage[];
  monstres: (Point & { zone: Zone })[];
  maisons: Maison[];
  obstacles: Obstacle[];
  depart: Point;
  /** Case devant la porte de la boutique. */
  boutique: Point;
};

const marquer = (grille: Uint8Array, r: Rect, v = 1) => {
  for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) if (dedans(i, j)) grille[idx(i, j)] = v;
};
const gonfler = (r: Rect, n: number): Rect => ({ x: r.x - n, y: r.y - n, w: r.w + 2 * n, h: r.h + 2 * n });

/** Chemins : les cases à paver et à laisser libres. */
function tracerChemins(personnages: Personnage[], maisons: Maison[]) {
  const chemin = new Uint8Array(L * H);
  /** Les points déjà reliés : chaque nouveau chemin part du plus proche, pour éviter le quadrillage. */
  const relies: Point[] = [DEPART];
  /** Large de 2 à 3 cases : à l'horizontale puis à la verticale, avec des bords qui ondulent. */
  const tracer = (a: Point, b: Point) => {
    const large = (k: number) => 2 + Number(Math.sin(k * 0.55) + Math.sin(k * 0.23 + 2) > 1);
    for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) {
      marquer(chemin, { x, y: a.y - (large(x) > 2 ? 1 : Number(Math.sin(x * 0.31) > 0)), w: 1, h: large(x) });
      relies.push({ x, y: a.y });
    }
    for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) {
      marquer(chemin, { x: b.x - (large(y) > 2 ? 1 : Number(Math.sin(y * 0.37) > 0)), y, w: large(y), h: 1 });
      relies.push({ x: b.x, y });
    }
    marquer(chemin, { x: b.x - 1, y: a.y - 1, w: 2, h: 2 });
  };
  for (const z of ["foret", "montagne", "ruines", "port"] as const) tracer(DEPART, HUBS[z]);
  const buts: Point[] = [
    ...personnages.filter((p) => !p.coffre).map((p) => ({ x: p.x + (p.boss ? 1 : 0), y: p.y + p.h })),
    ...maisons.map((m) => ({ x: m.porte.x, y: m.porte.y + 1 })),
    { x: 13, y: 62 }, { x: 14, y: 12 }, { x: 79, y: 60 }, QUAIS[0],
  ];
  const ecart = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  const plusProche = (b: Point) => relies.reduce((m, p) => (ecart(p, b) < ecart(m, b) ? p : m));
  // Du centre vers les bords : les grands axes se dessinent d'abord.
  for (const but of buts.sort((a, b) => ecart(a, DEPART) - ecart(b, DEPART))) tracer(plusProche(but), but);
  marquer(chemin, { x: 39, y: 33, w: 5, h: 2 }); // devant la boutique
  return chemin;
}

function placerPersonnages(quetes: Quest[]): Personnage[] {
  const personnages = new Map<string, Personnage>();
  // Les coffres existent avec ou sans quête au catalogue.
  for (const s of SECRETS) personnages.set(s.tresor, { pnj: s.tresor, nom: "Le coffre au trésor", zone: s.zone, boss: false, coffre: true, ...s.coffre, w: 1, h: 1, quetes: [] });
  for (const q of quetes) {
    let p = personnages.get(q.pnj);
    if (!p) {
      const [x, y] = PLACES[q.pnj];
      const boss = q.gardien === true;
      p = { pnj: q.pnj, nom: q.pnjNom, zone: q.zone, boss, coffre: false, x, y, w: boss ? 3 : 1, h: boss ? 2 : 1, quetes: [] };
      personnages.set(q.pnj, p);
    }
    p.quetes.push(q.id);
  }
  return [...personnages.values()];
}

export function construireCarte(quetes: Quest[] = QUETES): Carte {
  const r = hasard(2026);
  const personnages = placerPersonnages(quetes);
  const maisons: Maison[] = MAISONS.map((m) => ({ ...m, porte: { x: m.x + 1, y: m.y + 2 } }));
  const chemin = tracerChemins(personnages, maisons);

  const sols = new Array<number>(L * H).fill(SOL.herbe);
  const murs = new Uint8Array(L * H);
  const reserve = new Uint8Array(L * H); // chemins et clairières : aucun décor semé
  const occupe = new Uint8Array(L * H); // évite de superposer deux décors
  chemin.forEach((c, i) => c && ((sols[i] = SOL.chemin), (reserve[i] = 1)));

  for (const e of EAUX)
    for (let y = e.y; y < e.y + e.h; y++)
      for (let x = e.x; x < e.x + e.w; x++) {
        if (!dedans(x, y) || chemin[idx(x, y)]) continue;
        sols[idx(x, y)] = SOL.eau;
        murs[idx(x, y)] = occupe[idx(x, y)] = 1;
      }
  /** Change le sol d'un rectangle et le rend praticable. */
  const paver = (rect: Rect, s: number) => {
    for (let y = rect.y; y < rect.y + rect.h; y++)
      for (let x = rect.x; x < rect.x + rect.w; x++) {
        sols[idx(x, y)] = s;
        murs[idx(x, y)] = occupe[idx(x, y)] = 0;
        reserve[idx(x, y)] = 1;
      }
  };
  paver(PONTON, SOL.ponton);
  paver(ILE, SOL.herbe);
  paver(PLACE, SOL.place);
  const [mine, crypte] = [SECRETS[1].dedans, SECRETS[2].dedans];
  paver(mine, SOL.dalles);
  paver(crypte, SOL.dalles);

  marquer(murs, FONTAINE);
  marquer(occupe, FONTAINE);
  for (const p of personnages) {
    marquer(murs, p);
    marquer(occupe, gonfler(p, 1));
    // De quoi voir le personnage et tourner autour.
    if (!p.coffre) marquer(reserve, { x: p.x - 2, y: p.y - (p.boss ? 3 : 2), w: p.w + 4, h: p.h + (p.boss ? 6 : 5) });
  }

  const objets: Objet[] = [];
  const poser = (nom: NomModele, x: number, y: number, dx = 0, dy = 0) => {
    const m = MODELES[nom];
    objets.push({ nom, x, y, dx, dy });
    if (!m.solide) return void marquer(occupe, { x, y, w: m.w, h: m.h });
    const s = { x: x + m.solide[0], y: y + m.solide[1], w: m.solide[2], h: m.solide[3] };
    marquer(murs, s);
    marquer(occupe, s);
  };

  // Les maisons : tout bloque sauf la porte, et rien ne pousse devant.
  for (const m of maisons) {
    poser(m.modele, m.x, m.y);
    marquer(occupe, { x: m.x - 1, y: m.y, w: MODELES[m.modele].w + 2, h: 5 });
    marquer(reserve, { x: m.x - 1, y: m.y - 1, w: MODELES[m.modele].w + 2, h: 6 });
    murs[idx(m.porte.x, m.porte.y)] = 0;
    reserve[idx(m.porte.x, m.porte.y + 1)] = 1;
  }

  const falaises = new Uint8Array(L * H);
  // Une falaise ne coupe jamais un chemin.
  for (const f of FALAISES)
    for (let y = f.y; y < f.y + f.h; y++)
      for (let x = f.x; x < f.x + f.w; x++) if (dedans(x, y) && !chemin[idx(x, y)]) falaises[idx(x, y)] = murs[idx(x, y)] = occupe[idx(x, y)] = 1;
  // Enceintes des trésors : deux cases d'épaisseur autour de l'intérieur, sauf au passage.
  const passage = new Uint8Array(L * H);
  for (const o of OBSTACLES) if (o.id !== "barque") marquer(passage, o);
  for (const s of SECRETS.slice(0, 3)) {
    const ext = gonfler(s.dedans, 2);
    for (let y = ext.y; y < ext.y + ext.h; y++)
      for (let x = ext.x; x < ext.x + ext.w; x++) {
        const interieur = x >= s.dedans.x && y >= s.dedans.y && x < s.dedans.x + s.dedans.w && y < s.dedans.y + s.dedans.h;
        if (interieur || passage[idx(x, y)]) continue;
        murs[idx(x, y)] = 1;
        if (s.id !== "clairiere") falaises[idx(x, y)] = 1;
        occupe[idx(x, y)] = s.id === "clairiere" ? 0 : 1;
      }
    marquer(reserve, s.dedans);
  }
  passage.forEach((libre, i) => {
    if (!libre) return;
    murs[i] = 0;
    occupe[i] = reserve[i] = 1;
  });
  for (const o of OBSTACLES) for (const grille of [occupe, reserve]) marquer(grille, o);
  for (const q of QUAIS) marquer(reserve, gonfler({ ...q, w: 1, h: 1 }, 1));
  marquer(reserve, { x: 13, y: 60, w: 4, h: 4 });
  marquer(reserve, { x: 12, y: 12, w: 5, h: 3 });
  marquer(reserve, { x: 77, y: 58, w: 3, h: 4 });

  for (const [nom, x, y] of POSES) poser(nom, x, y);
  // Rien ne vient masquer une porte close.
  for (const [nom, x, y] of POSES) if (nom === "porteClose") marquer(occupe, { x: x - 3, y: y - 3, w: 7, h: 8 });

  // La mine est ceinte de rochers ; les plateaux portent quelques pierres et sapins.
  const mineExt = gonfler(mine, 2);
  for (let y = mineExt.y; y < mineExt.y + mineExt.h; y += 2)
    for (let x = mineExt.x; x < mineExt.x + mineExt.w; x += 2) {
      const dehors = x < mine.x || y < mine.y || x >= mine.x + mine.w - 1 || y >= mine.y + mine.h;
      if (dehors && murs[idx(x, y)] && murs[idx(x + 1, y + 1)] && !passage[idx(x, y)] && !passage[idx(x + 1, y)]) poser(r() < 0.7 ? "rocherGris" : "aiguilleGrise", x, y - (r() < 0.3 ? 1 : 0));
    }
  for (const f of FALAISES)
    for (let n = 0; n < (f.w * f.h) / 7; n++) {
      const x = f.x + Math.floor(r() * (f.w - 1)), y = f.y + Math.floor(r() * (f.h - 2));
      if (falaises[idx(x, y)] && falaises[idx(x + 1, y + 1)]) poser(zoneDe(x, y) === "montagne" ? (r() < 0.6 ? "sapinNeige" : "rocherNeige") : r() < 0.5 ? "caillou" : "arbreMort", x, y - 1);
    }
  for (const x of [80, 84, 88, 92]) poser("pilier", x, 54);

  const buissons = semer({ r, murs, occupe, reserve, chemin, sols, personnages, objets, poser });

  const monstres: Carte["monstres"] = [];
  for (const zone of ["foret", "montagne", "ruines", "port"] as const)
    for (let n = 0, essais = 0; n < 5 && essais < 20000; essais++) {
      const x = 2 + Math.floor(r() * (L - 4)), y = 2 + Math.floor(r() * (H - 4));
      if (zoneDe(x, y) !== zone || !chemin[idx(x, y)] || murs[idx(x, y)] || occupe[idx(x, y)] || Math.hypot(x - HUBS[zone].x, y - HUBS[zone].y) < 6) continue;
      // loin des personnages et des autres monstres
      if (personnages.some((p) => Math.hypot(p.x - x, p.y - y) < 4) || monstres.some((o) => Math.hypot(o.x - x, o.y - y) < 5)) continue;
      monstres.push({ x, y, zone });
      n++;
    }

  return { sols, murs, falaises, objets, buissons, personnages, monstres, maisons, obstacles: OBSTACLES, depart: DEPART, boutique: { x: 40, y: 33 } };
}
