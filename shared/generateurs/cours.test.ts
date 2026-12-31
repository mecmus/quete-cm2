import { describe, expect, it } from "vitest";
import { COURS, COURS_TEMPS, fiche, getCours } from "./cours";

describe("cours", () => {
  it("ids uniques et fiches complètes", () => {
    expect(new Set(COURS.map((c) => c.id)).size).toBe(COURS.length);
    for (const c of COURS) {
      expect(c.regle.length).toBeGreaterThan(20);
      expect(c.points.length).toBeGreaterThan(0);
      expect(c.exemples.length).toBeGreaterThan(0);
      expect(c.source).toBeTruthy();
    }
  });
  it("chaque temps a sa fiche", () => { for (const id of Object.values(COURS_TEMPS)) expect(getCours(id), id).toBeDefined(); });
  it("fiche courte", () => {
    expect(fiche("anglais/can")).toMatchObject({ titre: expect.any(String), regle: expect.any(String), exemple: expect.any(String) });
    expect(fiche("nexiste/pas")).toBeUndefined();
  });
});
