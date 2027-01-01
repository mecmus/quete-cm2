import { describe, expect, it } from "vitest";
import { bonusQuete, coeurs, debutSemaineParis, estMaitrise, gainEpreuve, gainMaximum, jourParis, lundiParis, minutesCetteSemaine, pointsReponse, reductibleRestant } from "./points";

const t = (iso: string) => Date.parse(iso);

describe("barème", () => {
  it("points, reprise arrondie en dessous, coeurs et amulette", () => {
    expect([1, 2, 3].map((d) => pointsReponse(d as 1 | 2 | 3))).toEqual([5, 13, 30]);
    expect([1, 2, 3].map((d) => pointsReponse(d as 1 | 2 | 3, true))).toEqual([2, 6, 15]);
    expect([coeurs(false), coeurs(true), coeurs(false, true), coeurs(true, true)]).toEqual([3, 5, 4, 6]);
  });
  it("bonus, avec moitié en plus sans faute (le demi monte), diminué de celui du meilleur niveau", () => {
    expect([1, 2, 3].map((d) => bonusQuete(d as 1 | 2 | 3, false))).toEqual([25, 75, 200]);
    expect([1, 2, 3].map((d) => bonusQuete(d as 1 | 2 | 3, true))).toEqual([38, 113, 300]);
    expect([bonusQuete(2, false, 1), bonusQuete(3, false, 2), bonusQuete(3, true, 1), bonusQuete(3, true, 2)]).toEqual([50, 125, 263, 188]);
    // monter marche par marche ou d'un coup rapporte le même bonus
    expect(bonusQuete(1, false) + bonusQuete(2, false, 1) + bonusQuete(3, false, 2)).toBe(bonusQuete(3, false));
  });
  const une = (sansFaute = false, reussites = 1) => ({ reussites, sansFaute });
  it("maîtrise : sans faute, deux réussites, niveau supérieur ou badge", () => {
    expect(estMaitrise(2, {})).toBe(false);
    expect(estMaitrise(2, { niveau: 2, niveaux: { 2: une() } })).toBe(false);
    expect(estMaitrise(2, { niveau: 2, niveaux: { 2: une(true) } })).toBe(true);
    expect(estMaitrise(2, { niveau: 2, niveaux: { 2: une(false, 2) } })).toBe(true);
    expect(estMaitrise(1, { niveau: 2, niveaux: { 2: une() } })).toBe(true);
    expect(estMaitrise(3, { niveau: 2, niveaux: { 2: une(true) } })).toBe(false);
    expect(estMaitrise(2, { badge: true })).toBe(true);
  });
  const base = { pointsReponses: 200, niveau: 2 as const, reussie: true, sansFaute: true, dejaReduitAujourdhui: 0 };
  const faite = { niveau: 2 as const, niveaux: { 2: une() } };
  it("nouveau niveau : tout, sans plafond", () => {
    expect(gainEpreuve({ ...base, acquis: {}, dejaReduitAujourdhui: 75 })).toEqual({ tarif: "plein", points: 200, bonus: 113, reduit: 0, plafondAtteint: false });
    expect(gainEpreuve({ ...base, acquis: { niveau: 1 } }).bonus).toBe(75);
  });
  it("sans record : 30 %, ou 10 % si le niveau était maîtrisé, sans bonus", () => {
    expect(gainEpreuve({ ...base, acquis: faite })).toEqual({ tarif: "rejeu", points: 60, bonus: 0, reduit: 60, plafondAtteint: false });
    expect(gainEpreuve({ ...base, acquis: { niveau: 2, niveaux: { 2: une(true) } } })).toMatchObject({ tarif: "maitrise", points: 20, bonus: 0, reduit: 20 });
    expect(gainEpreuve({ ...base, acquis: faite, reussie: false, niveau: 1 }).tarif).toBe("maitrise");
    expect(gainEpreuve({ ...base, acquis: faite, reussie: false, niveau: 3 }).tarif).toBe("rejeu");
    expect(gainEpreuve(base).tarif).toBe("rejeu"); // entraînement
    expect(gainEpreuve({ ...base, pointsReponses: 35 }).points).toBe(10);
    expect(gainEpreuve({ ...base, pointsReponses: 39, acquis: { badge: true, niveau: 2 } }).points).toBe(3);
  });
  it("gain maximum affiché par niveau, au tarif applicable", () => {
    const max = (acquis?: Parameters<typeof gainMaximum>[2]) => [1, 2, 3].map((d) => gainMaximum(6, d as 1 | 2 | 3, acquis, 0));
    expect(max()).toEqual([68, 191, 480]);
    expect(max(faite)).toEqual([3, 23, 368]);
    expect(max({ niveau: 2, niveaux: { 2: une(true) } })).toEqual([3, 7, 368]);
    expect(gainMaximum(6, 2, { niveau: 3 }, 70)).toBe(5);
  });
  it("plafond quotidien aux limites", () => {
    const g = (deja: number) => gainEpreuve({ ...base, dejaReduitAujourdhui: deja });
    expect(g(14)).toMatchObject({ points: 60, plafondAtteint: false });
    expect(g(15)).toMatchObject({ points: 60, plafondAtteint: true });
    expect(g(74)).toMatchObject({ points: 1, plafondAtteint: true });
    expect(g(75)).toMatchObject({ points: 0, plafondAtteint: true });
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
