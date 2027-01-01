import { describe, expect, it } from "vitest";
import { bonusQuete, coeurs, debutSemaineParis, gainEpreuve, gainMaximum, jourParis, lundiParis, minutesCetteSemaine, pointsReponse, reductibleRestant } from "./points";

const t = (iso: string) => Date.parse(iso);

describe("barème", () => {
  it("points, reprise arrondie en dessous, coeurs et amulette", () => {
    expect([1, 2, 3].map((d) => pointsReponse(d as 1 | 2 | 3))).toEqual([10, 25, 60]);
    expect([1, 2, 3].map((d) => pointsReponse(d as 1 | 2 | 3, true))).toEqual([5, 12, 30]);
    expect([coeurs(false), coeurs(true), coeurs(false, true), coeurs(true, true)]).toEqual([3, 5, 4, 6]);
  });
  it("bonus, avec moitié en plus sans faute, diminué de celui du meilleur niveau", () => {
    expect([1, 2, 3].map((d) => bonusQuete(d as 1 | 2 | 3, false))).toEqual([50, 150, 400]);
    expect([1, 2, 3].map((d) => bonusQuete(d as 1 | 2 | 3, true))).toEqual([75, 225, 600]);
    expect([bonusQuete(2, false, 1), bonusQuete(3, false, 2), bonusQuete(3, true, 1)]).toEqual([100, 250, 525]);
    // monter marche par marche ou d'un coup rapporte le même bonus
    expect(bonusQuete(1, false) + bonusQuete(2, false, 1) + bonusQuete(3, false, 2)).toBe(bonusQuete(3, false));
  });
  const base = { pointsReponses: 200, niveau: 2 as const, sansFaute: true, dejaReduitAujourdhui: 0 };
  it("nouveau niveau : tout, sans plafond", () => {
    expect(gainEpreuve({ ...base, record: true, dejaReduitAujourdhui: 150 })).toEqual({ points: 200, bonus: 225, reduit: 0, plafondAtteint: false });
    expect(gainEpreuve({ ...base, record: true, meilleur: 1 }).bonus).toBe(150);
  });
  it("rejouée ou échouée : 30 %, sans bonus", () => {
    expect(gainEpreuve({ ...base, record: false })).toEqual({ points: 60, bonus: 0, reduit: 60, plafondAtteint: false });
    expect(gainEpreuve({ ...base, pointsReponses: 35, record: false }).points).toBe(10);
  });
  it("gain maximum affiché par niveau, au tarif applicable", () => {
    expect([1, 2, 3].map((d) => gainMaximum(6, d as 1 | 2 | 3, undefined, 0))).toEqual([135, 375, 960]);
    expect([1, 2, 3].map((d) => gainMaximum(6, d as 1 | 2 | 3, 2, 0))).toEqual([18, 45, 735]);
    expect(gainMaximum(6, 2, 3, 140)).toBe(10);
  });
  it("plafond quotidien aux limites", () => {
    const g = (deja: number) => gainEpreuve({ ...base, record: false, dejaReduitAujourdhui: deja });
    expect(g(89)).toMatchObject({ points: 60, plafondAtteint: false });
    expect(g(90)).toMatchObject({ points: 60, plafondAtteint: true });
    expect(g(149)).toMatchObject({ points: 1, plafondAtteint: true });
    expect(g(150)).toMatchObject({ points: 0, plafondAtteint: true });
    expect(g(999)).toMatchObject({ points: 0 });
    expect(reductibleRestant(200)).toBe(0);
  });
});

describe("jours et semaines à Paris", () => {
  it("minuit en hiver (UTC+1) et en été (UTC+2)", () => {
    expect(jourParis(t("2026-01-10T22:59:59Z"))).toBe("2026-01-10");
    expect(jourParis(t("2026-01-10T23:00:00Z"))).toBe("2026-01-11");
    expect(jourParis(t("2026-07-10T21:59:59Z"))).toBe("2026-07-10");
    expect(jourParis(t("2026-07-10T22:00:00Z"))).toBe("2026-07-11");
  });
  it("la semaine commence le lundi à minuit", () => {
    expect(lundiParis(t("2026-03-22T22:59:59Z"))).toBe("2026-03-16");
    expect(lundiParis(t("2026-03-22T23:00:00Z"))).toBe("2026-03-23");
  });
  it("passage à l'heure d'été (29 mars 2026)", () => {
    expect(jourParis(t("2026-03-28T23:00:00Z"))).toBe("2026-03-29");
    expect(jourParis(t("2026-03-29T21:59:59Z"))).toBe("2026-03-29");
    expect(jourParis(t("2026-03-29T22:00:00Z"))).toBe("2026-03-30");
    expect(debutSemaineParis(t("2026-03-29T12:00:00Z"))).toBe(t("2026-03-22T23:00:00Z"));
    expect(debutSemaineParis(t("2026-03-30T12:00:00Z"))).toBe(t("2026-03-29T22:00:00Z"));
  });
  it("retour à l'heure d'hiver (25 octobre 2026)", () => {
    expect(debutSemaineParis(t("2026-10-25T12:00:00Z"))).toBe(t("2026-10-18T22:00:00Z"));
    expect(debutSemaineParis(t("2026-10-26T12:00:00Z"))).toBe(t("2026-10-25T23:00:00Z"));
  });
  it("temps d'écran de la semaine : en attente compris, refusés et semaine passée exclus", () => {
    const lundi = t("2026-03-29T22:00:00Z");
    const bons = [
      { minutes: 15, statut: "en_attente" as const, creeLe: lundi },
      { minutes: 30, statut: "valide" as const, creeLe: lundi + 1000 },
      { minutes: 60, statut: "refuse" as const, creeLe: lundi + 2000 },
      { minutes: 60, statut: "valide" as const, creeLe: lundi - 1 },
    ];
    expect(minutesCetteSemaine(bons, lundi + 3000)).toBe(45);
  });
});
