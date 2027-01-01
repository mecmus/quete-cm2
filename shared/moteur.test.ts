import { describe, expect, it } from "vitest";
import type { Difficulte, PublicQuestion } from "./contract";
import { getCours } from "./generateurs/cours";
import { distracteurs, fiche, formatsDe, genererQuestions, genererSerie, SUJETS, valeur, type Question, type Sujet } from "./moteur";

const graine = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const CLES = ["consigne", "enonce", "indices", "visuel", "difficulte", "format", "choix", "clavier", "unite", "den", "max", "mots", "items"];

/** Taille d'une série : les petites banques (homophones simples, frises) ne permettent pas plus. */
const taille = (sujet: Sujet, d: Difficulte) => (sujet === "homophones" && d === 1 ? 8 : 10);

function verifier(q: Question, d: Difficulte) {
  const p = q.publique, ou = JSON.stringify(p);
  expect(p.difficulte).toBe(d);
  expect(Object.keys(p).filter((k) => !CLES.includes(k)), ou).toEqual([]);
  for (const t of [p.consigne, q.solution, q.explication]) expect(t.trim(), ou).not.toBe("");
  expect(ou).not.toMatch(/undefined|NaN/);
  expect(q.solution + q.explication).not.toMatch(/undefined|NaN/);
  expect(getCours(q.cours!), q.cours).toBeDefined();
  expect(fiche(q.cours!), q.cours).toBeDefined();
  expect(q.corriger(q.reponse), ou).toBe(true);
  for (const mauvais of ["", "x".repeat(5000), [], [999], ["z"], null, undefined, 3, {}]) expect(q.corriger(mauvais as never), ou).toBe(false);

  if (p.format === "choix") {
    expect(p.choix.length, ou).toBeGreaterThanOrEqual(2);
    expect(p.choix).toContain(q.reponse);
    expect(new Set(p.choix.map(valeur)).size, ou).toBe(p.choix.length);
    for (const c of p.choix) expect(q.corriger(c), `${ou} ← ${c}`).toBe(c === q.solution);
  } else if (p.format === "saisie") {
    expect(q.corriger(q.solution), ou).toBe(true);
    expect(q.corriger(`  ${q.solution} `), ou).toBe(true);
    for (const faux of distracteurs(q.solution, [], graine(1))) expect(q.corriger(faux), `${ou} ← ${faux}`).toBe(false);
    expect(q.corriger("zzz"), ou).toBe(false);
  } else if (p.format === "droite") {
    for (let k = 0; k <= p.den * p.max; k++) expect(q.corriger(String(k)), ou).toBe(String(k) === q.reponse);
    expect(+q.reponse).toBeGreaterThan(0);
    expect(+q.reponse).toBeLessThan(p.den * p.max);
    expect(p.visuel).toBeUndefined();
  } else if (p.format === "mots") {
    const juste = q.reponse as number[];
    for (const i of juste) expect(p.mots[i], ou).toBeDefined();
    expect(q.corriger([...juste].reverse())).toBe(true);
    expect(q.corriger(juste.slice(1))).toBe(false);
    expect(q.corriger([...juste, p.mots.length - 1 === juste.at(-1) ? 0 : p.mots.length - 1])).toBe(juste.length + 1 === p.mots.length);
  } else {
    const juste = q.reponse as string[];
    expect(p.items.map((x) => x.id).sort()).toEqual([...juste].sort());
    expect(p.items.map((x) => x.id)).not.toEqual(juste); // l'ordre affiché ne donne pas la réponse
    expect(q.corriger([...juste].reverse())).toBe(false);
    expect(new Set(p.items.map((x) => x.texte)).size).toBe(p.items.length);
  }
}

describe.each(SUJETS)("sujet %s", (sujet) => {
  it.each([1, 2, 3] as const)("difficulté %i : 300 questions conformes", (d) => {
    const r = graine(100 + d), n = taille(sujet, d), formats = new Set<string>();
    let total = 0;
    while (total < 300) {
      const serie = genererQuestions({ sujet, difficulte: d, n, rng: r });
      expect(serie).toHaveLength(n);
      expect(new Set(serie.map((q) => JSON.stringify({ ...q.publique, choix: undefined, items: (q.publique as { items?: { texte: string }[] }).items?.map((x) => x.texte).sort() }))).size).toBe(n);
      for (const q of serie) { verifier(q, d); formats.add(q.publique.format); }
      total += serie.length;
    }
    if (d === 3 && formatsDe(sujet).includes("saisie")) expect(formats).toContain("saisie");
  }, 60_000);

  it.each([1, 2, 3] as const)("difficulté %i : aucune solution ne dépasse 70 % des questions", (d) => {
    const r = graine(500 + d), vues = new Map<string, number>(), total = 1000;
    for (let i = 0; i < total; i++) {
      const solution = genererQuestions({ sujet, difficulte: d, n: 1, rng: r })[0].solution.toLowerCase();
      vues.set(solution, (vues.get(solution) ?? 0) + 1);
    }
    const [frequente, fois] = [...vues].sort((a, b) => b[1] - a[1])[0];
    expect(fois / total, frequente).toBeLessThanOrEqual(0.7);
  }, 60_000);

  it("chaque format annoncé est produit", () => {
    for (const format of formatsDe(sujet)) {
      const essais = ([1, 2, 3] as const).map((d) => { try { return genererQuestions({ sujet, difficulte: d, n: 1, formats: [format as PublicQuestion["format"]], rng: graine(9) }); } catch { return []; } });
      expect(essais.flat().length, format).toBeGreaterThan(0);
      for (const q of essais.flat()) { expect(q.publique.format).toBe(format); verifier(q, q.publique.difficulte); }
    }
  });
});

describe("moteur", () => {
  it("écritures égales reconnues", () => {
    expect(valeur("2/4")).toBe(valeur("1/2"));
    expect(valeur("0,5")).toBe(valeur("0,50"));
    expect(valeur("1 200")).toBe(valeur("1200"));
    expect(valeur("1 + 1/2")).toBe(valeur("3/2"));
    for (const bonne of ["1/2", "0,5", "7", "14 h 05", "2 + 1/4", "0"]) {
      const faux = distracteurs(bonne, ["2/4", "0,50"], graine(2));
      expect(faux, bonne).toHaveLength(3);
      expect(new Set([bonne, ...faux].map(valeur)).size, bonne).toBe(4);
    }
  });
  it("tolérances d'origine : virgule ou point, fractions égales, contractions", () => {
    const serie = (sujet: Sujet) => genererQuestions({ sujet, difficulte: 3, n: 10, formats: ["saisie"], rng: graine(5) });
    for (const q of serie("decimaux")) expect(q.corriger(q.solution.replace(",", "."))).toBe(true);
    for (const q of serie("fractions-calculer")) { const [n, d] = q.solution.split("/").map(Number); expect(q.corriger(`${n * 2}/${d * 2}`)).toBe(true); }
    for (const q of serie("can").filter((x) => x.solution.includes("can't"))) expect(q.corriger(q.solution.replace("'", "’"))).toBe(true);
  });
  it("can ★ : il faut lire Yes ou No, les deux réponses sortent à parts égales", () => {
    const r = graine(11);
    let oui = 0;
    for (let i = 0; i < 1000; i++) {
      const q = genererQuestions({ sujet: "can", difficulte: 1, n: 1, rng: r })[0], p = q.publique;
      const lu = p.enonce!.match(/^Can (.+?) [a-zA-Z ]+\? (Yes|No)! .+ … [a-zA-Z ]+\.$/);
      expect(lu, p.enonce).not.toBeNull();
      expect(q.solution).toBe(lu![2] === "Yes" ? "can" : "can't");
      expect([...(p as { choix: string[] }).choix].sort()).toEqual(["can", "can to", "can't", "cans"]);
      if (q.solution === "can") oui++;
    }
    expect(oui).toBeGreaterThan(450);
    expect(oui).toBeLessThan(550);
  });
  it("au passé composé avec être, le féminin est accepté", () => {
    const r = graine(3);
    let vus = 0;
    for (let i = 0; i < 40; i++) for (const q of genererQuestions({ sujet: "conjugaison", difficulte: 3, n: 10, rng: r, formats: ["saisie"] })) {
      if (q.publique.enonce === "je (ou j') …" && q.solution.startsWith("suis ")) { expect(q.corriger(`${q.solution}e`)).toBe(true); vus++; }
    }
    expect(vus).toBeGreaterThan(0);
  });
  it("les choix ne sont pas toujours triés et la bonne réponse change de place", () => {
    const places = new Set(genererSerie({ sujets: ["mental", "be", "fractions-entier"], difficulte: 2, n: 30, formats: ["choix"], rng: graine(4) })
      .map((q) => (q.publique as { choix: string[] }).choix.indexOf(q.reponse as string)));
    expect(places.size).toBe(4);
  });
  it("série reproductible avec la même graine", () => {
    const serie = () => genererSerie({ sujets: ["natures", "histoire-t1", "problemes"], difficulte: 2, n: 12, rng: graine(8) }).map((q) => [q.publique, q.reponse]);
    expect(serie()).toEqual(serie());
  });
  it("erreurs claires", () => {
    expect(() => genererQuestions({ sujet: "toString", difficulte: 1, n: 1 })).toThrow("Sujet inconnu");
    expect(() => genererQuestions({ sujet: "homophones", difficulte: 1, n: 50, rng: graine(1) })).toThrow("Impossible");
  });
});
