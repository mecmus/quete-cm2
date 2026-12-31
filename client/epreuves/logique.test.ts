import { describe, expect, it } from "vitest";
import { avancer, collision, directionDe, zoomEntier } from "../monde/deplacement";
import { avancerJauge, basculer, DUREE_DALLE, JAUGE_VIDE, pointProche, poserPierre, taper } from "./logique";

describe("jauge des dalles", () => {
  it("ne valide qu'après un arrêt assez long sur la même dalle", () => {
    let j = avancerJauge(JAUGE_VIDE, 1, DUREE_DALLE - 100);
    expect(j.valide).toBeNull();
    j = avancerJauge(j, 1, 100);
    expect(j.valide).toBe(1);
    expect(avancerJauge(j, 2, 5000).valide).toBe(1);
  });
  it("repart de zéro si on sort ou change de dalle", () => {
    const j = avancerJauge(JAUGE_VIDE, 1, 900);
    expect(avancerJauge(j, null, 16)).toEqual(JAUGE_VIDE);
    expect(avancerJauge(j, 2, 16)).toEqual({ dalle: 2, temps: 16, valide: null });
  });
});

describe("réponses", () => {
  it("vise le point gradué le plus proche, sans sortir de la droite", () => {
    expect(pointProche(0.5, 4, 2)).toBe(4);
    expect(pointProche(-1, 4, 2)).toBe(0);
    expect(pointProche(2, 4, 2)).toBe(8);
  });
  it("pose les pierres à la suite et ne reprend que la dernière", () => {
    expect(poserPierre(["a"], "b")).toEqual(["a", "b"]);
    expect(poserPierre(["a", "b"], "b")).toEqual(["a"]);
    expect(poserPierre(["a", "b"], "a")).toEqual(["a", "b"]);
  });
  it("choisit des mots et les garde dans l'ordre de la phrase", () => {
    expect(basculer(basculer([], 3), 1)).toEqual([1, 3]);
    expect(basculer([1, 3], 3)).toEqual([1]);
  });
  it("écrit au pavé et efface", () => {
    expect(taper(taper("1", "/"), "4")).toBe("1/4");
    expect(taper("12", "⌫")).toBe("1");
  });
});

describe("déplacement", () => {
  const mur = (x: number) => x === 3;
  it("s'arrête contre un mur mais glisse le long", () => {
    expect(avancer(42, 40, 3, 2, mur)).toEqual({ x: 42, y: 42 });
    expect(collision(44, 40, mur)).toBe(true);
    expect(collision(3, 40, mur)).toBe(true); // hors de la carte
  });
  it("garde la dernière direction à l'arrêt", () => {
    expect(directionDe(0, 0, "gauche")).toBe("gauche");
    expect(directionDe(0, -1, "gauche")).toBe("haut");
  });
  it("choisit un zoom entier, au moins 2", () => {
    expect(zoomEntier(360, 640)).toBe(2);
    expect(zoomEntier(1280, 800)).toBe(3);
    expect(zoomEntier(1920, 1080)).toBe(5);
  });
});
