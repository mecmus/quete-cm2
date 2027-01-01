import { describe, expect, it } from "vitest";
import type { Outil } from "../../shared/professeurs";
import { touche, vitesse } from "./armes";
import { VITESSE } from "./heros";

const outils = (...o: Outil[]) => new Set(o);

describe("outils du monde", () => {
  it("les bottes font marcher 40 % plus vite", () => {
    expect(vitesse(outils())).toBe(VITESSE);
    expect(vitesse(outils("hache"))).toBe(VITESSE);
    expect(vitesse(outils("bottes"))).toBeCloseTo(VITESSE * 1.4);
  });

  it("la grande épée touche devant et un peu de côté, pas derrière ni au loin", () => {
    const vise = touche("epee", 100, 100, "droite");
    expect(vise(120, 100)).toBe(true);
    expect(vise(110, 115)).toBe(true);
    expect(vise(80, 100)).toBe(false);
    expect(vise(135, 100)).toBe(false);
    expect(vise(110, 125)).toBe(false);
  });

  it("l'arc atteint loin, tout droit, dans la direction du héros", () => {
    const vise = touche("arc", 100, 200, "haut");
    expect(vise(100, 100)).toBe(true);
    expect(vise(108, 150)).toBe(true);
    expect(vise(100, 80)).toBe(false);
    expect(vise(120, 150)).toBe(false);
    expect(vise(100, 250)).toBe(false);
  });
});
