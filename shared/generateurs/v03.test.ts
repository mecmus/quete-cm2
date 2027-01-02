/** Les sujets de la 0.3 : chaque réponse est recalculée ici, à partir de l'énoncé seul ou des tables de conjugaison. */
import { describe, expect, it } from "vitest";
import type { Difficulte, Visuel } from "../contract";
import { formatsDe, genererSerie, type Question, type Sujet } from "../moteur";
import { VERBS } from "./conjugaison";
import { getCours } from "./cours";

const graine = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const NIVEAUX: Difficulte[] = [1, 2, 3];
const SUJETS: Sujet[] = ["donnees", "multiples", "decimaux-calcul", "plus-que-parfait", "participe"];

/** 600 questions d'un sujet et d'un niveau, dans tous les formats qu'il sait faire. */
const lot = (sujet: Sujet, difficulte: Difficulte): Question[] => {
  const r = graine(difficulte * 991 + sujet.length);
  return Array.from({ length: 600 }, (_, i) =>
    genererSerie({ sujets: [sujet], difficulte, n: 1, rng: r, ...(i % 2 && { formats: formatsDe(sujet) }) })[0]);
};
const verbe = (infinitif: string) => VERBS.find((v) => v.infinitive === infinitif)!;
const nombre = (s: string) => Number(s.replace(/\s/g, "").replace(",", "."));

describe.each(SUJETS)("%s", (sujet) => {
  it.each(NIVEAUX)("★%i : une seule bonne réponse, jamais devinable par la consigne, fiche présente", (d) => {
    const solutions = new Map<string, number>(), parConsigne = new Map<string, Set<string>>();
    const questions = lot(sujet, d);
    for (const q of questions) {
      const p = q.publique;
      expect(q.corriger(q.reponse), p.enonce).toBe(true);
      if (p.format === "choix") {
        expect(new Set(p.choix).size, p.enonce).toBe(p.choix.length);
        expect(p.choix.length).toBeGreaterThanOrEqual(2);
        expect(p.choix.filter((c) => q.corriger(c)), `${p.enonce} ${p.choix.join(" | ")}`).toEqual([q.reponse]);
      }
      expect(p.enonce, p.consigne).toBeTruthy();
      expect(q.explication.length).toBeGreaterThan(20);
      expect(getCours(q.cours!), q.cours).toBeDefined();
      solutions.set(q.solution, (solutions.get(q.solution) ?? 0) + 1);
      parConsigne.set(p.consigne, (parConsigne.get(p.consigne) ?? new Set()).add(q.solution));
    }
    expect(Math.max(...solutions.values()) / questions.length).toBeLessThanOrEqual(0.7);
    for (const [consigne, vues] of parConsigne) if (questions.filter((q) => q.publique.consigne === consigne).length > 10) expect(vues.size, consigne).toBeGreaterThan(1);
  });
});

// ---------- Données ----------

const JOURS = ["lundi", "mardi", "mercredi", "jeudi"];
/** La réponse d'après la question et le seul graphique. */
function lireDonnees(e: string, v: Visuel): string {
  const jours = JOURS.filter((j) => e.toLowerCase().includes(j));
  const somme = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  let m: RegExpMatchArray | null;
  if (v.type === "circulaire") {
    const effectif = (nom: string) => { const p = v.parts.find((x) => x.nom === nom)!; return (v.total * p.num) / p.den; };
    if ((m = e.match(/^Combien y a-t-il (?:de |d')(\S+) de plus que (?:de |d')(\S+) \?$/))) return String(effectif(m[1]) - effectif(m[2]));
    if ((m = e.match(/ne sont pas des (\S+) \?$/))) return String(v.total - effectif(m[1]));
    return String(effectif(e.match(/^Combien y a-t-il (?:de |d')(\S+) \?$/)![1]));
  }
  let noms: string[], valeurs: number[];
  if (v.type === "tableau") {
    noms = v.lignes.map((l) => l[0].toLowerCase());
    // avec deux colonnes, la question nomme celle qu'il faut lire
    const colonne = v.entetes.length === 2 ? 1 : /vertes|barques|après-midi/.test(e) ? 2 : 1;
    valeurs = v.lignes.map((l) => Number(l[colonne]));
  } else if (v.type === "barres" || v.type === "courbe") {
    noms = v.series.map((s) => s.nom);
    valeurs = v.series.map((s) => s.valeur);
  } else throw new Error(v.type);
  const de = (nom: string) => valeurs[noms.indexOf(nom)];
  const haut = Math.max(...valeurs), bas = Math.min(...valeurs);
  const extreme = (x: number) => { expect(valeurs.filter((y) => y === x), e).toHaveLength(1); return noms[valeurs.indexOf(x)]; };
  if (/^(Quel jour|À quelle heure) /.test(e)) return extreme(/le moins|le plus froid/.test(e) ? bas : haut);
  if (/écart/.test(e)) return String(haut - bas);
  if (/^L'objectif était de/.test(e)) return String(Number(e.match(/\d+/)![0]) - somme(valeurs));
  if (/^Lundi et mardi réunis/.test(e)) return String(de("lundi") + de("mardi") - de("mercredi"));
  if (v.type === "courbe") {
    const [a, b] = [...e.matchAll(/à (\d+ h)/g)].map((x) => x[1]);
    return String(de(a) - de(b));
  }
  if (/en tout/.test(e)) return String(somme(jours.map(de)));
  if (/de plus/.test(e)) { const [a, b] = jours.sort((x, y) => e.indexOf(x) - e.indexOf(y)); return String(de(a) - de(b)); }
  expect(jours, e).toHaveLength(1);
  return String(de(jours[0]));
}

describe("données", () => {
  it.each(NIVEAUX)("★%i : réponses relues sur le graphique, graduations sans ambiguïté", (d) => {
    const types = new Set<string>();
    for (const q of lot("donnees", d)) {
      const p = q.publique, v = p.visuel!;
      types.add(v.type);
      // les espaces insécables de l'affichage redeviennent ordinaires pour la relecture
      const simple = (t: string) => t.replace(/\u00a0/g, " ");
      expect(simple(String(q.reponse)), `${p.enonce} ${JSON.stringify(v)}`).toBe(lireDonnees(simple(p.enonce!), JSON.parse(simple(JSON.stringify(v)))));
      if (v.type === "barres" || v.type === "courbe") {
        expect(v.max % v.pas).toBe(0);
        for (const s of v.series) {
          expect(Number.isInteger(s.valeur / (v.pas / 2)), JSON.stringify(v)).toBe(true);
          expect(s.valeur).toBeGreaterThan(0);
          expect(s.valeur).toBeLessThanOrEqual(v.max);
        }
      }
      if (v.type === "circulaire") {
        expect(v.parts.reduce((t, x) => t + x.num / x.den, 0)).toBe(1);
        for (const x of v.parts) { expect([2, 4, 8]).toContain(x.den); expect(Number.isInteger((v.total * x.num) / x.den)).toBe(true); }
      }
    }
    expect([...types].sort()).toEqual(d === 1 ? ["barres", "tableau"] : ["barres", "circulaire", "courbe", "tableau"]);
  });
});

// ---------- Multiples et diviseurs ----------

const diviseurs = (n: number) => Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0);
const ppcm = (a: number, b: number) => { let m = a; while (m % b) m += a; return m; };

describe("multiples", () => {
  it.each(NIVEAUX)("★%i : réponses recalculées, nombres dans les bornes du programme", (d) => {
    for (const q of lot("multiples", d)) {
      const e = q.publique.enonce!, r = String(q.reponse);
      const ns = (e.match(/\d+/g) ?? []).map(Number);
      const quatre = e.match(/^Voici quatre nombres : ([^.]+)\./)?.[1].match(/\d+/g)!.map(Number);
      const k = Number(e.match(/(?:multiple|multiples|diviseur) (?:de|d') ?(\d+)/)?.[1]);
      const unique = (garde: (x: number) => boolean, xs = quatre!) => { expect(xs.filter(garde), e).toHaveLength(1); return String(xs.find(garde)); };
      if (/^Le nombre/.test(e)) { expect([2, 5, 10]).toContain(k); expect(r, e).toBe(ns[0] % k === 0 ? "oui" : "non"); }
      else if (/intrus/.test(e)) expect(r, e).toBe(unique((x) => x % k !== 0));
      else if (/est un multiple de/.test(e)) { if (d === 1) expect([2, 5, 10]).toContain(k); expect(k).toBeLessThanOrEqual(10); expect(r, e).toBe(unique((x) => x % k === 0)); }
      else if (/est un diviseur de/.test(e)) { const n = ns[ns.length - 1]; expect(r, e).toBe(unique((x) => n % x === 0)); expect(Number(r)).toBeLessThanOrEqual(10); }
      else if (/se trouve entre/.test(e)) {
        const [m, bas, haut] = ns;
        expect(r, e).toBe(unique((x) => x % m === 0, Array.from({ length: haut - bas + 1 }, (_, i) => bas + i)));
      } else if (/divise à la fois/.test(e)) {
        const [a, b, ...choix] = ns;
        expect(Math.max(a, b)).toBeLessThanOrEqual(30);
        expect(r, e).toBe(unique((x) => a % x === 0 && b % x === 0, choix));
      } else if (/plus petit multiple commun/.test(e)) {
        const [a, b] = ns;
        expect(Math.max(a, b)).toBeLessThan(15);
        expect(r, e).toBe(String(ppcm(a, b)));
      } else {
        const [a, b] = ns, communs = diviseurs(a).filter((x) => b % x === 0);
        expect(Math.max(a, b)).toBeLessThanOrEqual(30);
        expect(r, e).toBe(String(/plus grand diviseur/.test(e) ? Math.max(...communs) : communs.length));
      }
    }
  });
});

// ---------- Décimaux ----------

describe("calcul avec les décimaux", () => {
  it.each(NIVEAUX)("★%i : résultats recalculés, trois chiffres au plus après la virgule", (d) => {
    for (const q of lot("decimaux-calcul", d)) {
      const m = q.publique.enonce!.match(/^([\d\s,]+) ([×:]) ([\d\s]+) = \?$/)!;
      // en millièmes, donc avec des entiers : aucun arrondi
      const milliemes = (s: string) => Math.round(nombre(s) * 1000);
      const a = milliemes(m[1]), b = nombre(m[3]), res = m[2] === "×" ? a * b : a / b;
      expect(Number.isInteger(res), q.publique.enonce).toBe(true);
      expect(milliemes(String(q.reponse)), q.publique.enonce).toBe(res);
      expect(String(q.reponse)).not.toMatch(/,(\d{4,}|\d*0$)/);
      if (d === 1) expect(b).toBe(10);
      if (d === 2) expect([2, 3, 4, 5, 6, 7, 8, 9, 10, 100, 1000]).toContain(b);
      if (d === 3) expect(m[2] === "×" ? b >= 10 || /,\d{3}$/.test(m[1]) : b >= 2 && b <= 9).toBe(true);
    }
  });
  it("accepte le point et les zéros inutiles", () => {
    const q = genererSerie({ sujets: ["decimaux-calcul"], difficulte: 3, n: 1, rng: graine(3) })[0];
    const r = String(q.reponse).replace(/\s/g, "");
    expect(q.corriger(r.replace(",", "."))).toBe(true);
    expect(q.corriger(r.includes(",") ? `${r}0` : `${r},0`)).toBe(true);
  });
});

// ---------- Conjugaison ----------

const PERSONNES: Record<string, number> = { "je": 0, "je (ou j')": 0, tu: 1, il: 2, nous: 3, vous: 4, ils: 5 };
const AVEC_ETRE = ["aller", "venir"];
const pqp = (infinitif: string, p: number, negatif: boolean) => {
  const aux = verbe(AVEC_ETRE.includes(infinitif) ? "être" : "avoir").forms["Imparfait"][p];
  const participe = verbe(infinitif).forms["Passé composé"][p].split(" ")[1];
  return negatif ? `n'${aux} pas ${participe}` : `${aux} ${participe}`;
};

describe("plus-que-parfait", () => {
  it.each(NIVEAUX)("★%i : formes conformes aux tables", (d) => {
    for (const q of lot("plus-que-parfait", d)) {
      const [, infinitif, negation] = q.publique.consigne.match(/^Conjugue « (\S+) » au plus-que-parfait(, à la forme négative)?\.$/)!;
      const p = PERSONNES[q.publique.enonce!.replace(" …", "")];
      expect(q.reponse, q.publique.enonce).toBe(pqp(infinitif, p, !!negation));
      if (d === 1) expect(infinitif === "être" || infinitif === "avoir" || verbe(infinitif).group === 1).toBe(true);
      if (d === 2) expect(verbe(infinitif).group < 3 || ["aller", "faire"].includes(infinitif)).toBe(true);
      if (d === 3) expect(["aller", "faire", "dire", "venir", "pouvoir", "voir", "vouloir", "prendre"]).toContain(infinitif);
      else expect(negation).toBeUndefined();
    }
  });
  it("accepte tous les genres possibles, le pronom, et rien d'autre", () => {
    const toutes = lot("plus-que-parfait", 3).filter((q) => q.publique.format === "saisie");
    const trouver = (enonce: string, fin: string) => toutes.find((q) => q.publique.enonce === enonce && q.publique.consigne.includes(`« venir » au plus-que-parfait${fin}`))!;
    const vous = trouver("vous …", ".");
    for (const r of ["étiez venus", "étiez venu", "étiez venue", "étiez venues", "Vous étiez venues"]) expect(vous.corriger(r), r).toBe(true);
    for (const r of ["étaient venus", "êtes venus", "aviez venu", "nous étiez venus"]) expect(vous.corriger(r), r).toBe(false);
    const je = trouver("je …", ", à la forme négative.");
    for (const r of ["n'étais pas venu", "je n’étais pas venue"]) expect(je.corriger(r), r).toBe(true);
    for (const r of ["étais pas venu", "n'étais venu pas", "n'étais pas venus"]) expect(je.corriger(r), r).toBe(false);
  });
});

/** Le genre et le nombre, tels que l'énoncé les donne. */
const GENRES: [RegExp, "ms" | "fs" | "mp" | "fp", number][] = [
  [/^Tom dit : « (Je|J')/, "ms", 0], [/^Inès dit : « (Je|J')/, "fs", 0], [/^Tom, tu /, "ms", 1], [/^Inès, tu /, "fs", 1],
  [/^Tom et Inès /, "mp", 5], [/^Tom /, "ms", 2], [/^Inès /, "fs", 2], [/^Les garçons disent : « Nous /, "mp", 3], [/^Les filles disent : « Nous /, "fp", 3],
  [/^Les garçons, vous /, "mp", 4], [/^Les filles, vous /, "fp", 4], [/^Les garçons /, "mp", 5], [/^Les filles /, "fp", 5],
];
const ACCORDS: Record<string, [string, string, string, string]> = {
  aller: ["allé", "allée", "allés", "allées"], venir: ["venu", "venue", "venus", "venues"], partir: ["parti", "partie", "partis", "parties"],
  arriver: ["arrivé", "arrivée", "arrivés", "arrivées"], tomber: ["tombé", "tombée", "tombés", "tombées"], rester: ["resté", "restée", "restés", "restées"],
  manger: ["mangé", "mangée", "mangés", "mangées"], choisir: ["choisi", "choisie", "choisis", "choisies"], prendre: ["pris", "prise", "pris", "prises"],
  voir: ["vu", "vue", "vus", "vues"], chanter: ["chanté", "chantée", "chantés", "chantées"], finir: ["fini", "finie", "finis", "finies"],
  faire: ["fait", "faite", "faits", "faites"], mettre: ["mis", "mise", "mis", "mises"],
};
const ETRE = ["aller", "venir", "partir", "arriver", "tomber", "rester"];
const RANG = { ms: 0, fs: 1, mp: 2, fp: 3 };
const COD_AVANT: Record<string, "ms" | "fs" | "mp" | "fp"> = {
  "La pomme": "fs", "Les pommes": "fp", "Le gâteau": "ms", "Les biscuits": "mp", "La luge": "fs", "Les fleurs": "fp", "Le livre": "ms", "Les bonnets": "mp",
  "La barque": "fs", "Les photos": "fp", "Le chemin": "ms", "Les skis": "mp", "La grenouille": "fs", "Les étoiles": "fp", "Le renard": "ms", "Les aigles": "mp",
  "La chanson": "fs", "Les berceuses": "fp", "Le refrain": "ms", "Les airs": "mp",
  "La maquette": "fs", "Les maquettes": "fp", "Le dessin": "ms", "Les puzzles": "mp", "La tarte": "fs", "Les cabanes": "fp", "Le pain": "ms", "Les nichoirs": "mp",
  "La veste": "fs", "Les bottes": "fp", "Le bonnet": "ms", "Les gants": "mp",
};

describe("participe passé", () => {
  it("★ : l'auxiliaire attendu, être et avoir à parts comparables, jamais « je »", () => {
    let etre = 0;
    const questions = lot("participe", 1);
    for (const q of questions) {
      const e = q.publique.enonce!;
      const [, , personne] = GENRES.find(([re]) => re.test(e))!;
      expect(personne).not.toBe(0);
      const infinitif = Object.keys(ACCORDS).find((i) => ACCORDS[i].some((f) => e.includes(`… ${f} `)))!;
      const aux = ETRE.includes(infinitif) ? "être" : "avoir";
      if (aux === "être") etre++;
      expect(q.reponse, e).toBe(verbe(aux).forms["Présent"][personne]);
    }
    expect(etre / questions.length).toBeGreaterThan(0.35);
    expect(etre / questions.length).toBeLessThan(0.65);
  });
  it.each([2, 3] as const)("★%i : accord avec le sujet, avec le COD placé avant, ou pas d'accord", (d) => {
    const cas = new Set<string>();
    for (const q of lot("participe", d)) {
      const e = q.publique.enonce!, infinitif = q.publique.consigne.match(/« (\S+) »/)![1];
      const cod = Object.keys(COD_AVANT).find((c) => e.startsWith(`${c} qu`));
      let genre: "ms" | "fs" | "mp" | "fp" = "ms";
      if (cod) { cas.add("cod avant"); genre = COD_AVANT[cod]; }
      else if (ETRE.includes(infinitif)) { cas.add("être"); genre = GENRES.find(([re]) => re.test(e))![1]; }
      else { cas.add("cod après"); expect(e).toMatch(/… (une?|des|le|la) /); }
      expect(q.reponse, e).toBe(ACCORDS[infinitif][RANG[genre]]);
    }
    expect([...cas].sort()).toEqual(d === 2 ? ["être"] : ["cod après", "cod avant", "être"]);
  });
  it("accepte le participe seul ou précédé du bon auxiliaire", () => {
    const q = lot("participe", 2).find((x) => x.publique.format === "saisie" && /^Les filles /.test(x.publique.enonce!) && !x.publique.enonce!.includes("«") && !x.publique.enonce!.includes(", vous"))!;
    const r = String(q.reponse);
    for (const t of [r, ` ${r.toUpperCase()} `, `sont ${r}`]) expect(q.corriger(t), t).toBe(true);
    for (const t of [`ont ${r}`, r.slice(0, -1)]) expect(q.corriger(t), t).toBe(false);
  });
});
