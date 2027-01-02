import { describe, expect, it } from "vitest";
import type { Difficulte, Quest, Zone } from "./contract";
import { SUJETS_DOMAINE } from "./domaines";
import { formatsDe, genererExamen, genererSerie, SUJETS, type Sujet } from "./moteur";
import { DOMAINES } from "./professeurs";
import { formatsQuete, MODE_FORMATS, QUETES, QUETES_SOURCES } from "./quetes";
import { statuts, sujetsEntrainement, tirage } from "./regles";

const graine = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const parId = new Map(QUETES.map((q) => [q.id, q]));
const REGIONS: Zone[] = ["foret", "montagne", "ruines", "port"];
const ordinaire = (q: Quest) => !q.gardien && !q.tresor;
const quete = (id: string) => parId.get(id)!;

/** `nbQuestions` distinctes, dans un format que le mode sait jouer. */
function verifier(q: Quest, sujets: Sujet[], niveau: Difficulte, graines: number) {
  const formats = formatsQuete(q.id, niveau);
  for (const f of formats) expect(MODE_FORMATS[q.mode], f).toContain(f);
  for (let g = 1; g <= graines; g++) {
    const serie = genererSerie({ sujets, formats, difficulte: niveau, n: q.nbQuestions, rng: graine(g * 7919) });
    expect(serie).toHaveLength(q.nbQuestions);
    const vues = serie.map(({ publique: p }) => JSON.stringify({ ...p, choix: undefined, items: p.format === "ordre" ? p.items.map((x) => x.texte).sort() : undefined }));
    expect(new Set(vues).size, `${q.id} ★${niveau} graine ${g}`).toBe(q.nbQuestions);
    for (const x of serie) {
      expect(formats).toContain(x.publique.format);
      expect(x.publique.difficulte).toBe(niveau);
      expect(x.corriger(x.reponse)).toBe(true);
    }
  }
}

describe("catalogue", () => {
  it("identifiants et personnages uniques", () => {
    expect(parId.size).toBe(QUETES.length);
    expect(new Set(QUETES.map((q) => q.pnj)).size).toBe(QUETES.length);
    expect(Object.keys(QUETES_SOURCES).sort()).toEqual([...parId.keys()].sort());
  });
  it("au moins 5 quêtes par région, un gardien de 15 questions après 4 quêtes", () => {
    for (const zone of REGIONS) {
      const quetes = QUETES.filter((q) => q.zone === zone), gardiens = quetes.filter((q) => q.gardien);
      expect(quetes.filter(ordinaire).length, zone).toBeGreaterThanOrEqual(5);
      expect(gardiens).toHaveLength(1);
      expect(gardiens[0].nbQuestions).toBe(15);
      expect(gardiens[0].prerequis.filter((id) => parId.get(id)?.zone === zone).length).toBeGreaterThanOrEqual(4);
    }
  });
  it("niveaux : au moins deux par quête ordinaire, ★★ pour les gardiens, ★★★ pour le final et les trésors", () => {
    for (const q of QUETES) {
      if (ordinaire(q)) expect(q.niveaux.length, q.id).toBeGreaterThanOrEqual(2);
      else expect(q.niveaux, q.id).toEqual(q.gardien && q.zone !== "village" ? [2] : [3]);
      expect(q.niveaux, q.id).toEqual([...new Set(q.niveaux)].sort());
    }
  });
  it("un trésor de 8 questions par région, avec son outil et sa tenue", () => {
    const tresors = QUETES.filter((q) => q.tresor);
    expect(tresors.map((q) => [q.id, q.pnj, q.tresor!.outil, q.nbQuestions])).toEqual([
      ["tresor-foret", "Tresor-foret", "hache", 8], ["tresor-montagne", "Tresor-montagne", "pioche", 8],
      ["tresor-ruines", "Tresor-ruines", "marteau", 8], ["tresor-port", "Tresor-port", "rame", 8],
    ]);
    expect(new Set(tresors.map((q) => q.tresor!.tenue)).size).toBe(4);
  });
  it("final après les 4 gardiens, tutoriels très faciles", () => {
    const final = quete("village-final");
    expect(final.nbQuestions).toBe(20);
    expect([...final.prerequis].sort()).toEqual(REGIONS.map((z) => `${z}-gardien`).sort());
    expect(QUETES.filter((q) => q.zone === "village" && q.niveaux[0] === 1 && !q.prerequis.length).length).toBeGreaterThanOrEqual(2);
  });
  it("chaque sujet est dans un domaine et un seul, et dans une quête de région", () => {
    expect(DOMAINES.flatMap((d) => SUJETS_DOMAINE[d]).sort()).toEqual([...SUJETS].sort());
    const couverts = new Set(QUETES.filter((q) => ordinaire(q) && q.zone !== "village").flatMap((q) => QUETES_SOURCES[q.id].sujets));
    expect(SUJETS.filter((s) => !couverts.has(s))).toEqual([]);
  });
  it("prérequis existants, sans cycle, tout est atteignable avec les outils", () => {
    for (const q of QUETES) for (const p of q.prerequis) expect(parId.has(p), `${q.id} → ${p}`).toBe(true);
    const faites = new Set<string>(), outils = QUETES.flatMap((q) => (q.tresor ? [q.tresor.outil] : []));
    for (let avant = -1; avant !== faites.size; ) {
      avant = faites.size;
      for (const [id, s] of statuts(faites, [...DOMAINES], outils)) if (s === "disponible") faites.add(id);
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

  it.each(QUETES)("$id : chaque niveau annoncé tient sur 150 graines", (q) => {
    const { sujets } = QUETES_SOURCES[q.id];
    // aucun sujet inscrit ne reste muet à tous les niveaux de la quête
    for (const s of sujets) expect(q.niveaux.some((n) => formatsDe(s).some((f) => formatsQuete(q.id, n).includes(f))), s).toBe(true);
    for (const niveau of q.niveaux) verifier(q, sujets, niveau, 150);
  }, 60_000);

  it.each(DOMAINES)("examen de %s : 3 questions ★ puis 5 ★★, sans doublon, sur 500 graines", (domaine) => {
    const r = graine(104729);
    for (let g = 1; g <= 500; g++) {
      const serie = genererExamen(SUJETS_DOMAINE[domaine], r);
      expect(serie.map((x) => x.publique.difficulte)).toEqual([1, 1, 1, 2, 2, 2, 2, 2]);
      expect(new Set(serie.map(({ publique: p }) => JSON.stringify({ ...p, difficulte: undefined, choix: undefined, items: p.format === "ordre" ? p.items.map((x) => x.texte).sort() : undefined }))).size, `graine ${g}`).toBe(8);
      for (const x of serie) expect(MODE_FORMATS.duel).toContain(x.publique.format);
      if (domaine === "grammaire")
        expect(new Set(serie.slice(0, 3).map((x) => x.cours)), `graine ${g}`).toEqual(new Set(["grammaire/natures", "grammaire/fonctions"]));
    }
  }, 60_000);

  it.each(DOMAINES)("avec le seul domaine %s, tout ce qui reste au programme se génère", (domaine) => {
    for (const q of QUETES) {
      const sujets = tirage(q, [domaine]);
      if (sujets.length) for (const niveau of q.niveaux) verifier(q, sujets, niveau, 30);
    }
  }, 120_000);
});

describe("programme", () => {
  const tous = [...DOMAINES];
  const sans = (...coupes: string[]) => tous.filter((d) => !coupes.includes(d));
  const FRANCAIS = ["conjugaison", "grammaire", "orthographe"];

  it("une quête sans sujet actif est hors programme, sauf au village", () => {
    const s = statuts(new Set(), ["anglais"], []);
    expect(s.get("foret-bibliotheque")).toBe("hors_programme");
    expect(s.get("foret-gardien")).toBe("hors_programme");
    expect(s.get("port-perroquet")).toBe("disponible");
    expect([s.get("village-bienvenue"), s.get("village-panier")]).toEqual(["disponible", "disponible"]);
    expect(tirage(quete("village-panier"), ["anglais"])).toEqual(["be", "have", "can"]);
    expect(tirage(quete("village-bienvenue"), ["anglais"])).toEqual(["be"]);
  });
  it("le gardien demande min(4, quêtes actives de la région), n'importe lesquelles", () => {
    const actifs = sans("conjugaison", "grammaire"); // restent les échos et les affiches
    expect(statuts(new Set(["foret-echos"]), actifs, []).get("foret-gardien")).toBe("verrouillee");
    expect(statuts(new Set(["foret-echos", "foret-affiches"]), actifs, []).get("foret-gardien")).toBe("disponible");
    const quatre = ["foret-bibliotheque", "foret-grimoire", "foret-affiches", "foret-echos"];
    expect(statuts(new Set(quatre), tous, []).get("foret-gardien")).toBe("disponible");
    expect(statuts(new Set(quatre.slice(1)), tous, []).get("foret-gardien")).toBe("verrouillee");
  });
  it("le final n'exige pas le cristal d'une région hors programme", () => {
    const gardiens = new Set(["montagne-gardien", "ruines-gardien", "port-gardien"]);
    expect(statuts(gardiens, tous, []).get("village-final")).toBe("verrouillee");
    expect(statuts(gardiens, sans(...FRANCAIS), []).get("village-final")).toBe("disponible");
  });
  it("un trésor ne s'ouvre qu'avec son outil", () => {
    expect(statuts(new Set(), tous, []).get("tresor-foret")).toBe("verrouillee");
    expect(statuts(new Set(), tous, ["hache"]).get("tresor-foret")).toBe("disponible");
    expect(statuts(new Set(), sans(...FRANCAIS), ["hache"]).get("tresor-foret")).toBe("hors_programme");
  });
  it("l'entraînement ne tire que des sujets actifs", () => {
    expect(sujetsEntrainement("foret", ["conjugaison", "anglais"])).toEqual(["conjugaison", "plus-que-parfait", "participe"]);
    expect(sujetsEntrainement("foret", ["anglais"])).toEqual(["be", "have", "can"]);
    expect(sujetsEntrainement("village", ["anglais"]).sort()).toEqual(["be", "can", "have"]);
  });
});
