import { describe, expect, it } from "vitest";
import type { Zone } from "../../shared/contract";
import { QUETES } from "../../shared/quetes";
import { abords, atteignables, construireCarte, H, idx, L, PLACES, zoneDe } from "./carte";

const carte = construireCarte();
const libres = atteignables(carte);
const ZONES: Zone[] = ["village", "foret", "montagne", "ruines", "port"];

describe("carte", () => {
  it("fait 96 x 72 cases, toutes avec un sol", () => {
    expect([L, H, carte.sols.length]).toEqual([96, 72, 96 * 72]);
    expect(carte.sols.every((s) => Number.isInteger(s) && s >= 0)).toBe(true);
  });

  it("place chaque personnage des quêtes, dans sa région", () => {
    for (const q of QUETES.filter((x) => !x.tresor)) {
      expect(PLACES[q.pnj], q.pnj).toBeDefined();
      const p = carte.personnages.find((x) => x.pnj === q.pnj)!;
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

  it("rend chaque personnage atteignable à pied depuis le départ", () => {
    for (const p of carte.personnages) expect(abords(p).some((c) => libres.has(idx(c.x, c.y))), p.pnj).toBe(true);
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
});
