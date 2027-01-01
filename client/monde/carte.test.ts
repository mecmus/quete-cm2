import { describe, expect, it } from "vitest";
import type { Quest, Zone } from "../../shared/contract";
import { DOMAINES, PROFESSEURS } from "../../shared/professeurs";
import { QUETES } from "../../shared/quetes";
import { abords, atteignables, positionSure, surCase } from "./acces";
import { construireCarte, H, idx, L, PLACES, TUILE, zoneDe } from "./carte";
import { mursSalle, PROF, SALLE, ENTREE, SORTIE } from "./interieurs";
import { SECRETS } from "./lieux";

const carte = construireCarte();
const libres = atteignables(carte);
const ZONES: Zone[] = ["village", "foret", "montagne", "ruines", "port"];
const dans = (cases: Set<number>, r: { x: number; y: number; w: number; h: number }) =>
  [...cases].filter((i) => i % L >= r.x && i % L < r.x + r.w && Math.floor(i / L) >= r.y && Math.floor(i / L) < r.y + r.h).length;

describe("carte", () => {
  it("fait 96 x 72 cases, toutes avec un sol", () => {
    expect([L, H, carte.sols.length]).toEqual([96, 72, 96 * 72]);
    expect(carte.sols.every((s) => Number.isInteger(s) && s >= 0)).toBe(true);
  });

  it("place chaque personnage des quêtes, dans sa région", () => {
    for (const q of QUETES) {
      const p = carte.personnages.find((x) => x.pnj === q.pnj)!;
      if (!p.coffre) expect(PLACES[q.pnj], q.pnj).toBeDefined();
      expect(p.quetes).toContain(q.id);
      expect(zoneDe(p.x, p.y), q.pnj).toBe(q.zone);
    }
  });

  it("ne met aucun personnage dans un mur, un décor, un buisson ou un autre personnage", () => {
    const prises = new Set<number>();
    for (const p of carte.personnages)
      for (let y = p.y; y < p.y + p.h; y++)
        for (let x = p.x; x < p.x + p.w; x++) {
          expect(prises.has(idx(x, y)), p.pnj).toBe(false);
          prises.add(idx(x, y));
        }
    for (const b of carte.buissons) expect(prises.has(idx(b.x, b.y))).toBe(false);
    expect(carte.murs[idx(carte.depart.x, carte.depart.y)]).toBe(0);
  });

  it("rend chaque personnage hors des lieux secrets atteignable à pied sans outil", () => {
    for (const p of carte.personnages.filter((x) => !x.coffre)) expect(abords(p).some((c) => libres.has(idx(c.x, c.y))), p.pnj).toBe(true);
  });

  it("rend chaque région et la boutique atteignables", () => {
    const zones = new Set([...libres].map((i) => zoneDe(i % L, Math.floor(i / L))));
    for (const z of ZONES) expect(zones.has(z), z).toBe(true);
    expect(libres.has(idx(carte.boutique.x, carte.boutique.y))).toBe(true);
  });

  it("met des monstres hors du village seulement, sur des cases atteignables", () => {
    expect(carte.monstres.length).toBeGreaterThanOrEqual(16);
    for (const m of carte.monstres) {
      expect(m.zone).not.toBe("village");
      expect(libres.has(idx(m.x, m.y))).toBe(true);
    }
  });

  it("a huit maisons dans la zone de leur professeur, dont la porte s'atteint sans outil", () => {
    expect(carte.maisons.map((m) => m.domaine).sort()).toEqual([...DOMAINES].sort());
    for (const m of carte.maisons) {
      expect(zoneDe(m.porte.x, m.porte.y), m.domaine).toBe(PROFESSEURS.find((p) => p.domaine === m.domaine)!.zone);
      expect(libres.has(idx(m.porte.x, m.porte.y)), m.domaine).toBe(true);
    }
  });
});

describe("lieux secrets", () => {
  for (const s of SECRETS) {
    const coffre = carte.personnages.find((p) => p.pnj === s.tresor)!;
    const voisin = (cases: Set<number>) => abords(coffre).some((c) => cases.has(idx(c.x, c.y)));

    it(`${s.nom} : fermé sans son outil, même avec tous les autres`, () => {
      const autres = PROFESSEURS.map((p) => p.outil).filter((o) => o !== s.outil);
      for (const cases of [libres, atteignables(carte, autres, { buissons: false })]) {
        expect(dans(cases, s.dedans)).toBe(0);
        expect(voisin(cases)).toBe(false);
      }
    });

    it(`${s.nom} : ouvert avec ${s.outil}, jusqu'au coffre`, () => {
      expect(voisin(atteignables(carte, [s.outil]))).toBe(true);
      expect(zoneDe(coffre.x, coffre.y)).toBe(s.zone);
    });
  }

  it("fonctionne avec une quête au trésor au catalogue", () => {
    const quetes: Quest[] = [...QUETES.filter((q) => !q.pnj.startsWith("Tresor-")), ...SECRETS.map((s) => ({ ...QUETES[0], id: s.tresor.toLowerCase(), pnj: s.tresor, zone: s.zone }))];
    const c = construireCarte(quetes);
    for (const s of SECRETS) expect(c.personnages.find((p) => p.pnj === s.tresor)!.quetes).toEqual([s.tresor.toLowerCase()]);
  });

  it("garde le coffre sans quête", () => {
    const c = construireCarte(QUETES.filter((q) => !q.pnj.startsWith("Tresor-")));
    for (const s of SECRETS) expect(c.personnages.find((p) => p.pnj === s.tresor)!.quetes).toEqual([]);
  });
});

describe("position enregistrée", () => {
  const sur = (x: number, y: number) => ({ x: Math.floor(x / TUILE), y: Math.floor((y + 4) / TUILE) });
  const libre = (p: { x: number; y: number }, cases = libres) => {
    const c = sur(p.x, p.y);
    return cases.has(idx(c.x, c.y));
  };

  it("est gardée si elle est libre", () => {
    const p = surCase(48, 39);
    expect(positionSure(carte, p)).toEqual(p);
  });

  it("devenue un mur, ramène à l'endroit libre le plus proche", () => {
    for (const m of carte.maisons) {
      const mur = surCase(m.x, m.y + 1);
      const p = positionSure(carte, mur);
      expect(libre(p)).toBe(true);
      expect(Math.hypot(p.x - mur.x, p.y - mur.y)).toBeLessThan(5 * TUILE);
    }
    for (const dehors of [{ x: -40, y: -40 }, { x: 5000, y: 5000 }]) expect(libre(positionSure(carte, dehors))).toBe(true);
  });

  it("ne tombe jamais sur une porte", () => {
    const m = carte.maisons[0];
    expect(sur(positionSure(carte, surCase(m.porte.x, m.porte.y)).x, positionSure(carte, surCase(m.porte.x, m.porte.y)).y)).not.toEqual(m.porte);
  });

  it("dans un lieu secret, n'est gardée qu'avec l'outil", () => {
    const ile = SECRETS.find((s) => s.id === "ile")!;
    const p = surCase(ile.coffre.x, ile.coffre.y + 2);
    expect(positionSure(carte, p, ["rame"])).toEqual(p);
    expect(libre(positionSure(carte, p))).toBe(true);
    expect(positionSure(carte, p)).not.toEqual(p);
  });
});

describe("salles des professeurs", () => {
  for (const domaine of DOMAINES)
    it(`${domaine} : une sortie et le professeur à portée`, () => {
      const mur = mursSalle(domaine);
      const vus = new Set([`${ENTREE.x},${ENTREE.y}`]);
      const file = [ENTREE];
      for (const p of file)
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = p.x + dx, y = p.y + dy;
          if (x < 0 || y < 0 || x >= SALLE.w || y >= SALLE.h || mur(x, y) || vus.has(`${x},${y}`)) continue;
          vus.add(`${x},${y}`);
          file.push({ x, y });
        }
      expect(mur(ENTREE.x, ENTREE.y)).toBe(false);
      expect(vus.has(`${SORTIE.x},${SORTIE.y}`)).toBe(true);
      expect(vus.has(`${PROF.x},${PROF.y + 1}`)).toBe(true);
    });
});
