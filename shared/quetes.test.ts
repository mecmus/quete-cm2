import { describe, expect, it } from "vitest";
import type { Zone } from "./contract";
import { formatsDe, genererSerie, SUJETS } from "./moteur";
import { MODE_FORMATS, QUETES, QUETES_SOURCES } from "./quetes";

const graine = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const parId = new Map(QUETES.map((q) => [q.id, q]));
const REGIONS: Zone[] = ["foret", "montagne", "ruines", "port"];

describe("catalogue", () => {
  it("identifiants et personnages uniques", () => {
    expect(parId.size).toBe(QUETES.length);
    expect(new Set(QUETES.map((q) => q.pnj)).size).toBe(QUETES.length);
    expect(Object.keys(QUETES_SOURCES).sort()).toEqual([...parId.keys()].sort());
  });
  it("au moins 5 quêtes par région, un gardien de 15 questions après 4 quêtes", () => {
    for (const zone of REGIONS) {
      const quetes = QUETES.filter((q) => q.zone === zone), gardiens = quetes.filter((q) => q.gardien);
      expect(quetes.length - gardiens.length, zone).toBeGreaterThanOrEqual(5);
      expect(gardiens).toHaveLength(1);
      expect(gardiens[0].nbQuestions).toBe(15);
      expect(gardiens[0].prerequis.filter((id) => parId.get(id)?.zone === zone).length).toBeGreaterThanOrEqual(4);
    }
  });
  it("final après les 4 gardiens, tutoriels très faciles", () => {
    const final = parId.get("village-final")!;
    expect(final.nbQuestions).toBe(20);
    expect([...final.prerequis].sort()).toEqual(REGIONS.map((z) => `${z}-gardien`).sort());
    expect(QUETES.filter((q) => q.zone === "village" && q.difficulte === 1 && !q.prerequis.length).length).toBeGreaterThanOrEqual(2);
  });
  it("tous les domaines sont couverts par une quête de région", () => {
    const couverts = new Set(QUETES.filter((q) => !q.gardien && q.zone !== "village").flatMap((q) => QUETES_SOURCES[q.id].sujets));
    expect(SUJETS.filter((s) => !couverts.has(s))).toEqual([]);
  });
  it("prérequis existants, sans cycle, tout est atteignable", () => {
    for (const q of QUETES) for (const p of q.prerequis) expect(parId.has(p), `${q.id} → ${p}`).toBe(true);
    const faites = new Set<string>();
    for (let avant = -1; avant !== faites.size; ) {
      avant = faites.size;
      for (const q of QUETES) if (q.prerequis.every((p) => faites.has(p))) faites.add(q.id);
    }
    expect(faites.size).toBe(QUETES.length);
  });
  it("dialogues courts", () => {
    for (const { id, dialogue: d } of QUETES) {
      expect(d.intro.length, id).toBeGreaterThanOrEqual(2);
      expect(d.intro.length, id).toBeLessThanOrEqual(4);
      for (const x of [d.succes, d.echec]) { expect(x.length, id).toBeGreaterThanOrEqual(1); expect(x.length, id).toBeLessThanOrEqual(2); }
    }
  });
  it.each(QUETES)("$id : mode compatible, nbQuestions réalisable", (quete) => {
    const { sujets, formats } = QUETES_SOURCES[quete.id];
    for (const f of formats) expect(MODE_FORMATS[quete.mode], f).toContain(f);
    for (const s of sujets) expect(formatsDe(s).filter((f) => formats.includes(f)), s).not.toEqual([]);
    for (let g = 1; g <= 50; g++) {
      const serie = genererSerie({ sujets, formats, difficulte: quete.difficulte, n: quete.nbQuestions, rng: graine(g * 7919) });
      expect(serie).toHaveLength(quete.nbQuestions);
      for (const q of serie) { expect(MODE_FORMATS[quete.mode]).toContain(q.publique.format); expect(q.corriger(q.reponse)).toBe(true); }
    }
  }, 60_000);
});
