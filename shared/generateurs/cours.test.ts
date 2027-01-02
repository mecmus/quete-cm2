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
  it("les fiches de la 0.3 citent le BO et restent à valider", () => {
    for (const id of ["geometrie/donnees", "calcul/multiples", "calcul/decimaux-operations", "conjugaison/plus-que-parfait", "conjugaison/participe-passe"]) {
      expect(getCours(id), id).toMatchObject({ valide: false, source: expect.stringContaining("BO n°16 du 17 avril 2025") });
    }
  });
  it("chaque temps a sa fiche", () => { for (const id of Object.values(COURS_TEMPS)) expect(getCours(id), id).toBeDefined(); });
  it("fiche courte", () => {
    expect(fiche("anglais/can")).toMatchObject({ titre: expect.any(String), regle: expect.any(String), exemple: expect.any(String) });
    expect(fiche("nexiste/pas")).toBeUndefined();
  });
});
