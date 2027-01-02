/**
 * Moteur de questions : transforme les générateurs en `FullQuestion` du contrat.
 *
 * Règle générale des difficultés :
 *   1 = une notion simple, petits nombres, réponse à choisir ;
 *   2 = le niveau attendu au CM2, choix ou saisie ;
 *   3 = plusieurs étapes, saisie, grands nombres ou pièges.
 * La règle propre à chaque sujet est écrite au-dessus de sa définition.
 * Sans `formats`, on prend les formats habituels de la difficulté ; avec `formats`, tous ceux que le sujet sait faire.
 */
import type { Answer, Difficulte, FullQuestion, PublicQuestion, Visuel } from "./contract";
import * as anglais from "./generateurs/anglais";
import * as calcul from "./generateurs/calcul";
import * as conj from "./generateurs/conjugaison";
import { COURS_TEMPS } from "./generateurs/cours";
import { decimauxCalcul } from "./generateurs/decimaux-calcul";
import { donnees } from "./generateurs/donnees";
import * as fractions from "./generateurs/fractions";
import * as geometrie from "./generateurs/geometrie";
import * as grammaire from "./generateurs/grammaire";
import * as histoire from "./generateurs/histoire";
import { multiples } from "./generateurs/multiples";
import * as orthographe from "./generateurs/orthographe";
import { participe } from "./generateurs/participe";
import { plusQueParfait } from "./generateurs/plus-que-parfait";
import * as problemes from "./generateurs/problemes";
import type { Generateur } from "./generateurs/tirage";

export { fiche } from "./generateurs/cours";

export type Rng = calcul.Rng;
export type Format = PublicQuestion["format"];
/** La réponse attendue reste côté serveur, comme le reste de la question. */
export type Question = FullQuestion & { reponse: Answer };
export type Sujet =
  | "conjugaison" | "natures" | "fonctions" | "homophones" | "fautes"
  | "mental" | "operations" | "decimaux" | "grands-nombres" | "problemes" | "geometrie"
  | `fractions-${fractions.Theme}`
  | `histoire-${histoire.ThemeId}`
  | anglais.Theme
  | "donnees" | "multiples" | "decimaux-calcul" | "plus-que-parfait" | "participe";

// ---------- Outils ----------

const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T,>(r: Rng, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
const shuffle = <T,>(r: Rng, xs: readonly T[]) => xs.map((x) => [r(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const LONGUEUR_MAX = 200;
const texte = (a: Answer): a is string => typeof a === "string" && a.length <= LONGUEUR_MAX;
const liste = (a: Answer): a is number[] | string[] => Array.isArray(a) && a.length <= LONGUEUR_MAX;
/** Recolle les mots d'une phrase sans espace après une apostrophe ni avant une virgule ou un point. */
const phrase = (mots: string[]) => mots.join(" ").replace(/(['’]) /g, "$1").replace(/ ([,.])/g, "$1");

/** Valeur d'une réponse, pour repérer deux écritures égales (2/4 et 1/2, 0,5 et 0,50). */
export function valeur(s: string): string {
  const x = s.replace(/\s/g, "").replace(/(cm²|m²|cm|km|hm|dam|dm|mm|m|kg|hg|dag|g|hL|daL|dL|cL|mL|L|€|min)$/, "");
  const nombre = (v: number) => String(Math.round(v * 1e6) / 1e6);
  let m;
  if ((m = x.match(/^(\d+)h(\d\d)$/))) return `h${+m[1] * 60 + +m[2]}`;
  if ((m = x.match(/^(\d+)\+(\d+)\/(\d+)$/))) return nombre(+m[1] + +m[2] / +m[3]);
  if ((m = x.match(/^(\d+)\/(\d+)$/))) return nombre(+m[1] / +m[2]);
  if (/^\d+([,.]\d+)?$/.test(x)) return nombre(Number(x.replace(",", ".")));
  return s.trim().toLowerCase();
}

/** Réponses voisines, pour compléter les erreurs typiques quand il en manque. */
function voisines(bonne: string): string[] {
  let m;
  if ((m = bonne.match(/^(\d+) h (\d\d)$/))) {
    const t = +m[1] * 60 + +m[2];
    return [10, -10, 60, -60, 30].map((d) => `${Math.floor((t + d) / 60)} h ${String((t + d) % 60).padStart(2, "0")}`);
  }
  if ((m = bonne.match(/^(\d+) \+ (\d+)\/(\d+)$/))) {
    const [n, a, d] = [+m[1], +m[2], +m[3]];
    return [`${n + 1} + ${a}/${d}`, `${Math.max(0, n - 1)} + ${a}/${d}`, `${n} + ${d - a}/${d}`, `${n} + ${a + 1}/${d}`, `${a} + ${n}/${d}`];
  }
  if ((m = bonne.match(/^(\d+)\/(\d+)$/))) {
    const [n, d] = [+m[1], +m[2]];
    return [`${d}/${Math.max(1, n)}`, `${n + 1}/${d}`, `${Math.max(0, n - 1)}/${d}`, `${n}/${d + 1}`, `${n + 2}/${d}`, `${n}/${d * 2}`];
  }
  const v = Number(bonne.replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(v)) return [];
  const dec = bonne.split(",")[1]?.length ?? 0;
  const ecarts = [v + 1, v - 1, v + 2, v + 10, v - 10, v * 10, ...(dec ? [v + 0.1, v / 10] : [v + 3])];
  return ecarts.filter((x) => x >= 0).map((x) => calcul.fr(x, dec));
}

/** Trois mauvaises réponses distinctes, jamais égales à la bonne. */
export function distracteurs(bonne: string, pieges: string[], r: Rng): string[] {
  const vues = new Set([valeur(bonne)]);
  const out: string[] = [];
  for (const x of [...shuffle(r, pieges), ...shuffle(r, voisines(bonne))]) {
    if (out.length === 3) break;
    if (!vues.has(valeur(x))) { vues.add(valeur(x)); out.push(x); }
  }
  return out;
}

// ---------- Fabrication ----------

type Commun = { consigne: string; enonce?: string; indices?: string[]; visuel?: Visuel; explication: string; cours: string; /** Identité de la question, contre les doublons. */ cle?: string };
type Brouillon = Commun & (
  | { format: "choix"; choix: string[]; bonne: string }
  | { format: "saisie"; clavier: "nombre" | "fraction" | "texte"; unite?: string; bonne: string; check: (s: string) => boolean }
  | { format: "droite"; den: number; max: number; k: number; solution: string }
  | { format: "mots"; mots: string[]; indicesJustes: number[] }
  | { format: "ordre"; items: { id: string; texte: string }[]; ordre: string[] }
);

function finir(b: Brouillon, difficulte: Difficulte, r: Rng): Question {
  const base = { consigne: b.consigne, difficulte, ...(b.enonce && { enonce: b.enonce }), ...(b.indices && { indices: b.indices }), ...(b.visuel && { visuel: b.visuel }) };
  const fin = { explication: b.explication, cours: b.cours };
  switch (b.format) {
    case "choix":
      return { ...fin, publique: { ...base, format: "choix", choix: shuffle(r, b.choix) }, reponse: b.bonne, solution: b.bonne, corriger: (a) => a === b.bonne };
    case "saisie":
      return { ...fin, publique: { ...base, format: "saisie", clavier: b.clavier, ...(b.unite && { unite: b.unite }) }, reponse: b.bonne, solution: b.bonne, corriger: (a) => texte(a) && b.check(a) };
    case "droite":
      return { ...fin, publique: { ...base, format: "droite", den: b.den, max: b.max }, reponse: String(b.k), solution: b.solution, corriger: (a) => texte(a) && a.trim() === String(b.k) };
    case "mots": {
      const justes = b.indicesJustes;
      return { ...fin, publique: { ...base, format: "mots", mots: b.mots }, reponse: justes, solution: justes.map((i) => b.mots[i].replace(/[,.;:!?]+$/, "")).join(", "),
        corriger: (a) => liste(a) && a.length === justes.length && justes.every((i) => (a as unknown[]).includes(i)) };
    }
    case "ordre": {
      const t = new Map(b.items.map((x) => [x.id, x.texte]));
      return { ...fin, publique: { ...base, format: "ordre", items: b.items }, reponse: b.ordre, solution: b.ordre.map((id) => t.get(id)).join(" → "),
        corriger: (a) => liste(a) && a.length === b.ordre.length && b.ordre.every((id, i) => a[i] === id) };
    }
  }
}

/** Une réponse numérique, à choisir ou à écrire. `fixes` impose la liste des choix. */
function numerique(format: Format, r: Rng, q: Commun & { reponse: string; pieges?: string[]; fixes?: string[]; unite?: string; clavier?: "nombre" | "fraction" | "texte"; check: (s: string) => boolean }): Brouillon | null {
  const commun: Commun = { consigne: q.consigne, enonce: q.enonce, visuel: q.visuel, explication: q.explication, cours: q.cours, cle: q.cle };
  if (format === "saisie") return { ...commun, format, clavier: q.clavier ?? "nombre", unite: q.unite, bonne: q.reponse, check: q.check };
  if (format !== "choix") return null;
  const avecUnite = (x: string) => (q.unite ? `${x} ${q.unite}` : x);
  const choix = q.fixes ?? [q.reponse, ...distracteurs(q.reponse, q.pieges ?? [], r)];
  return { ...commun, format, choix: choix.map(avecUnite), bonne: avecUnite(q.reponse) };
}

/** Des éléments à ranger ; les identifiants sont donnés après le mélange pour ne rien révéler. */
function rangement(r: Rng, q: Commun, ranges: string[]): Brouillon {
  let melange = shuffle(r, ranges);
  if (melange.join("|") === ranges.join("|")) melange = [...melange.slice(1), melange[0]];
  const items = melange.map((t, i) => ({ id: "abcdef"[i], texte: t }));
  return { ...q, format: "ordre", items, ordre: ranges.map((t) => items.find((x) => x.texte === t)!.id), cle: [...ranges].join("|") };
}

/** `nb` nombres de valeurs différentes, rangés du plus petit au plus grand. */
function croissants(nb: number, tirer: () => [number, string]): string[] {
  const vus = new Map<number, string>();
  while (vus.size < nb) { const [v, t] = tirer(); vus.set(v, t); }
  return [...vus].sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}
const RANGE = "Range du plus petit au plus grand.";

type Def = {
  /** Tout ce que le sujet sait faire. */
  formats: Format[];
  /** Formats habituels pour les difficultés 1, 2 et 3. */
  usuels: [Format[], Format[], Format[]];
  gen: (d: Difficulte, format: Format, r: Rng) => Brouillon | null;
};
const CHOIX_SAISIE: Def["usuels"] = [["choix"], ["choix", "saisie"], ["saisie"]];

// ---------- Français ----------

/**
 * Conjugaison. 1 : présent des verbes réguliers, être et avoir. 2 : les mêmes, aller et faire, à quatre temps.
 * 3 : verbes à piège (manger, appeler…) et autres verbes du 3e groupe, avec le passé simple (3e personne seulement).
 */
const conjugaison: Def = {
  formats: ["choix", "saisie"], usuels: CHOIX_SAISIE,
  gen(d, format, r) {
    const simples = ["chanter", "jouer", "finir", "grandir", "choisir", "être", "avoir"];
    const courants = [...simples, "aller", "faire"];
    // au niveau 3, le passé simple revient deux fois plus souvent
    const temps = pick(r, d === 1 ? (["Présent"] as const) : d === 2 ? (["Présent", "Imparfait", "Futur simple", "Passé composé"] as const) : [...conj.TENSES, "Passé simple" as const]);
    // au niveau 2, le présent ne reprend pas les verbes du niveau 1
    const verbe = pick(r, conj.VERBS.filter((v) => (d === 1 ? simples.includes(v.infinitive) : d === 3 ? !courants.includes(v.infinitive)
      : courants.includes(v.infinitive) && (temps !== "Présent" || !simples.includes(v.infinitive)))));
    const personne = temps === "Passé simple" ? pick(r, [2, 5]) : int(r, 0, 5);
    const forme = verbe.forms[temps][personne];
    const q: conj.Question = { verb: verbe, tense: temps, person: personne, pronoun: conj.pronoun(personne, forme), answer: forme };
    // avec l'auxiliaire être, le participe peut s'accorder au féminin (je suis venue)
    const variantes: string[] = [];
    if (temps === "Passé composé" && /^(suis|es|est|sommes|êtes|sont) /.test(forme)) {
      if (personne < 2) variantes.push(`${forme}e`);
      if (personne === 3) variantes.push(forme.replace(/s$/, "es"));
      if (personne === 4) { const s = forme.replace(/s$/, ""); variantes.push(s, `${s}e`, `${s}es`); }
    }
    const check = (s: string) => conj.check(q, s) || variantes.some((v) => conj.check({ ...q, answer: v }, s));
    // « j' » annoncerait une voyelle : on affiche les deux formes
    const sujet = personne === 0 ? "je (ou j')" : q.pronoun.trim();
    const commun: Commun = { consigne: `Conjugue « ${verbe.infinitive} » : ${temps.toLowerCase()}.`, enonce: `${sujet} …`, explication: `${q.pronoun}${forme}. ${conj.RULES[temps]}`, cours: COURS_TEMPS[temps] };
    if (format === "saisie") return { ...commun, format, clavier: "texte", bonne: forme, check };
    const memeTemps = verbe.forms[temps], autresTemps = conj.TENSES.map((t) => verbe.forms[t][personne]);
    const faux = [...new Set([...shuffle(r, memeTemps), ...shuffle(r, autresTemps)])].filter((c) => !check(c));
    return { ...commun, format: "choix", choix: [forme, ...shuffle(r, faux.slice(0, 5)).slice(0, 3)], bonne: forme };
  },
};

/** « du pré » : article contracté noté préposition dans les données, on ne l'interroge pas. */
const douteux = (p: grammaire.Phrase, cible: string) => p.id === "g10" && (cible === "PREP" || cible === "D");

/**
 * Natures (et fonctions plus bas). 1 : nom, verbe, déterminant. 2 : adjectif et pronom.
 * 3 : adverbe, préposition, conjonction.
 */
const natures: Def = {
  formats: ["choix", "mots"], usuels: [["choix"], ["choix", "mots"], ["mots"]],
  gen(d, format, r) {
    const permises: grammaire.Nature[] = d === 1 ? ["N", "V", "D"] : d === 2 ? ["A", "P"] : ["ADV", "PREP", "C"];
    const p = pick(r, grammaire.PHRASES);
    const questions = grammaire.questionsFor(p, "nature").filter((q) => permises.includes(q.cible as grammaire.Nature) && !douteux(p, q.cible));
    if (!questions.length) return null;
    const q = pick(r, questions), cible = q.cible as grammaire.Nature, mots = p.mots.map((m) => m[0]);
    const explication = `${q.reponse.map((i) => `« ${mots[i]} »`).join(", ")} : ${grammaire.NATURE[cible]}.`;
    if (format === "mots") return { format, consigne: q.consigne, mots, indicesJustes: q.reponse, explication, cours: q.cours };
    const i = pick(r, q.reponse);
    if (mots.filter((m) => m === mots[i]).length > 1) return null;
    const bonne = grammaire.NATURE[cible];
    return { format: "choix", consigne: `Quelle est la nature du mot « ${mots[i]} » ?`, enonce: phrase(mots), bonne,
      choix: [bonne, ...shuffle(r, Object.values(grammaire.NATURE).filter((x) => x !== bonne)).slice(0, 3)], explication: `« ${mots[i]} » : ${bonne}.`, cours: q.cours };
  },
};

/** Fonctions. 1 : sujet et verbe. 2 : COD et compléments de lieu et de temps. 3 : COD, COI, attribut, manière. */
const fonctions: Def = {
  formats: ["choix", "mots"], usuels: [["choix"], ["choix", "mots"], ["mots"]],
  gen(d, format, r) {
    const permis: grammaire.Role[] = d === 1 ? ["S", "V"] : d === 2 ? ["COD", "CCL", "CCT"] : ["COD", "COI", "ATT", "CCM"];
    const p = pick(r, grammaire.PHRASES);
    const questions = grammaire.questionsFor(p, "fonction").filter((q) => permis.includes(q.cible as grammaire.Role));
    if (!questions.length) return null;
    const q = pick(r, questions), role = q.cible as grammaire.Role, mots = p.mots.map((m) => m[0]);
    const groupe = phrase(q.reponse.map((i) => mots[i]));
    const bonne = grammaire.ROLE[role];
    const commun = { explication: `« ${groupe} » est ${bonne}.`, cours: q.cours };
    if (format === "mots") return { ...commun, format, consigne: q.consigne, mots, indicesJustes: q.reponse };
    return { ...commun, format: "choix", consigne: `Quelle est la fonction de « ${groupe} » ?`, enonce: phrase(mots), bonne,
      choix: [bonne, ...shuffle(r, Object.values(grammaire.ROLE).filter((x) => x !== bonne)).slice(0, 3)] };
  },
};

const ASTUCES: Record<string, string> = {
  "a|à": "Remplace par « avait » : si la phrase marche, c'est « a ».", "est|et": "Remplace par « était » pour « est », par « et puis » pour « et ».",
  "son|sont": "« sont » peut devenir « étaient » ; « son » peut devenir « mon ».", "on|ont": "« ont » peut devenir « avaient » ; « on » peut devenir « il ».",
  "ces|ses": "« ses » veut dire les siens ; « ces » sert à montrer.", "ou|où": "« ou » peut devenir « ou bien » ; « où » indique un lieu.",
  "ce|se": "« se » est devant un verbe ; « ce » est devant un nom.", "leur|leurs": "Devant un verbe, « leur » ne prend jamais de s. Devant un nom au pluriel : « leurs ».",
  "la|là": "« là » indique un lieu, comme « ici ».", "l'a|la": "« l'a » peut devenir « l'avait ».",
};
const astuce = (h: orthographe.Homophone) => ASTUCES[h.choix.map((c) => c.toLowerCase()).sort().join("|")] ?? "Essaie de remplacer le mot par un autre.";

/** Homophones. 1 : a/à, et/est, son/sont, on/ont. 2 : les autres paires (ces/ses, ou/où, se/ce…). 3 : deux phrases à compléter d'un coup. */
const homophones: Def = {
  formats: ["choix", "saisie"], usuels: CHOIX_SAISIE,
  gen(d, format, r) {
    const banque = d === 1 ? orthographe.HOMOPHONES.slice(0, 9) : orthographe.HOMOPHONES.slice(9);
    const a = pick(r, banque);
    const cours = orthographe.COURS_HOMOPHONES;
    const egal = (x: string, y: string) => x.trim().replace(/’/g, "'").toLowerCase() === y.toLowerCase();
    if (d < 3) {
      const commun = { consigne: format === "choix" ? "Quel mot complète la phrase ?" : `Écris « ${[...a.choix].sort().join(" » ou « ")} ».`, enonce: a.phrase.replace("{}", "…"),
        explication: `${a.phrase.replace("{}", a.bonne)} ${astuce(a)}`, cours, cle: a.id };
      if (format === "choix") return { ...commun, format, choix: a.choix, bonne: a.bonne };
      return { ...commun, format: "saisie", clavier: "texte", bonne: a.bonne, check: (s) => egal(s, a.bonne) };
    }
    const b = pick(r, orthographe.HOMOPHONES.filter((x) => astuce(x) !== astuce(a)));
    const bonne = `${a.bonne} / ${b.bonne}`;
    const commun = { consigne: format === "choix" ? "Quels mots complètent les deux phrases ?" : "Écris les deux mots qui manquent, dans l'ordre.",
      enonce: `1) ${a.phrase.replace("{}", "…")}  2) ${b.phrase.replace("{}", "…")}`, explication: `${astuce(a)} ${astuce(b)}`, cours, cle: [a.id, b.id].sort().join("+") };
    if (format === "choix") return { ...commun, format, bonne, choix: a.choix.flatMap((x) => b.choix.map((y) => `${x} / ${y}`)) };
    return { ...commun, format: "saisie", clavier: "texte", bonne, check: (s) => { const m = s.trim().split(/[\s/,;]+/); return m.length === 2 && egal(m[0], a.bonne) && egal(m[1], b.bonne); } };
  },
};

/** Mauvaises écritures proposées pour chaque mot fautif de la chasse. */
const FAUSSES: Record<string, string[]> = {
  "venait": ["venais", "venaient", "venai"], "et": ["est", "es", "ai"], "heures": ["heure", "heurs", "heur"], "pesait": ["pesaient", "pesais", "pesai"],
  "là": ["la", "l'a", "l'as"], "écris": ["écrit", "écrits", "écrie"], "ouverte": ["ouvert", "ouvertes", "ouverts"], "dégringole": ["dégringolent", "dégringoles", "dégringolé"],
  "la": ["là", "l'a", "l'as"], "avait": ["avais", "avaient", "avez"], "voulaient": ["voulait", "voulais", "voulez"], "c'était": ["s'était", "c'étais", "s'étais"],
  "gardais": ["gardait", "gardaient", "gardé"], "herbus": ["herbu", "herbue", "herbues"], "à": ["a", "as", "ah"], "son": ["sont", "sons", "s'ont"], "ramenait": ["ramenais", "ramenaient", "ramené"],
};
const nu = (w: string) => orthographe.splitPunct(w)[0];

/**
 * Chasse aux fautes (textes du domaine public). 1 : une faute dans une phrase, avec son type en indice.
 * 2 : sans indice, une faute à toucher dans tout le texte, ou le mot désigné à écrire.
 * 3 : plusieurs fautes dans tout un texte, ou une faute à trouver dans le texte puis à récrire.
 */
const fautes: Def = {
  formats: ["choix", "mots", "saisie"], usuels: [["choix", "mots"], ["mots", "saisie"], ["mots", "saisie"]],
  gen(d, format, r) {
    // proposer des écritures est réservé au niveau 1
    if (format === "choix" && d > 1) return null;
    const chasse = pick(r, orthographe.CHASSES), originaux = chasse.texte.split(" ");
    const cours = (f: orthographe.Faute) => f.cours;
    if (d === 3 && format === "mots") {
      const choisies = shuffle(r, chasse.fautes).slice(0, int(r, 2, chasse.fautes.length)).sort((a, b) => a.index - b.index);
      const mots = orthographe.texteFautif({ ...chasse, fautes: choisies });
      return { format, consigne: "Plusieurs mots sont mal écrits. Touche-les tous.", indices: [`Il y a ${choisies.length} mots à trouver.`], mots, indicesJustes: choisies.map((f) => f.index),
        explication: choisies.map((f) => `${f.fautif} → ${f.original} : ${f.regle}`).join(" "), cours: cours(choisies[0]) };
    }
    const f = pick(r, chasse.fautes);
    const finDePhrase = (i: number) => /[.!?]$/.test(originaux[i]);
    let debut = f.index, fin = f.index;
    while (debut > 0 && !finDePhrase(debut - 1)) debut--;
    while (fin < originaux.length - 1 && !finDePhrase(fin)) fin++;
    if ((d === 2 && format === "mots") || (d === 3 && format === "saisie")) [debut, fin] = [0, originaux.length - 1];
    const mots = orthographe.texteFautif({ ...chasse, fautes: [f] }).slice(debut, fin + 1);
    const commun = { explication: `${f.fautif} → ${f.original}. ${f.regle}`, cours: cours(f), cle: `${chasse.id}:${f.index}` };
    const indices = d === 1 ? [`Type de faute : ${f.type}.`] : undefined;
    if (format === "mots") return { ...commun, format, consigne: "Un mot est mal écrit. Touche-le.", indices, mots, indicesJustes: [f.index - debut] };
    if (format === "choix") return { ...commun, format, consigne: `Le mot « ${f.fautif} » est mal écrit ici. Choisis la bonne écriture.`, enonce: mots.join(" "), indices, bonne: f.original, choix: [f.original, ...FAUSSES[f.original]] };
    const consigne = d === 3 ? "Un mot est mal écrit. Trouve-le et écris-le sans faute." : `Le mot « ${nu(mots[f.index - debut])} » est mal écrit ici. Écris-le sans faute.`;
    return { ...commun, format: "saisie", clavier: "texte", consigne, enonce: mots.join(" "), indices, bonne: f.original, check: (s) => orthographe.corrige({ ...f, original: f.original.toLowerCase() }, s.toLowerCase()) };
  },
};

// ---------- Mathématiques ----------

/**
 * Calcul (mental, opérations, décimaux, grands nombres). 1 : une étape, petits nombres. 2 : les techniques du CM2.
 * 3 : deux opérations enchaînées, nombres jusqu'aux millions. Rangement : 3 nombres, puis 4, puis 5 qui se ressemblent.
 */
const calculs = (theme: "mental" | "operations" | "decimaux" | "grands-nombres", ordre = false): Def => ({
  formats: ["choix", "saisie", ...(ordre ? (["ordre"] as const) : [])], usuels: CHOIX_SAISIE,
  gen(d, format, r) {
    if (format === "ordre") {
      // au niveau 3, les nombres ne diffèrent qu'après un début commun : il faut comparer rang par rang
      const commun = int(r, 1, 99);
      const tirer = (): [number, string] => {
        if (theme === "decimaux") {
          if (d < 3) { const v = int(r, 1, d === 1 ? 99 : 999) / (d === 1 ? 10 : 100); return [v, calcul.fr(v, d)]; }
          const dec = int(r, 1, 3), v = commun + int(r, 1, 10 ** dec - 1) / 10 ** dec;
          return [v, calcul.fr(v, dec).replace(/0+$/, "").replace(/,$/, "")];
        }
        const v = d === 1 ? int(r, 1000, 99_999) : d === 2 ? int(r, 100_000, 9_999_999) : commun * 1_000_000 + int(r, 0, 999) * 1000 + int(r, 0, 999);
        return [v, calcul.fr(v)];
      };
      const ranges = croissants(d + 2, tirer);
      return rangement(r, { consigne: RANGE, explication: `Compare chiffre par chiffre, en commençant par la gauche : ${ranges.join(" < ")}.`, cours: `calcul/${theme}` }, ranges);
    }
    const [q] = calcul.makeQuestions(1, [theme], r, d);
    const operation = q.enonce.endsWith("= ?"), manque = q.enonce.includes("+ ?");
    const commun = { consigne: operation ? "Calcule." : manque ? "Trouve le nombre qui manque." : q.enonce, enonce: operation || manque ? q.enonce : undefined,
      explication: `${q.aide} Réponse : ${q.reponse}.`, cours: q.cours };
    const check = (s: string) => calcul.check(q, s);
    // une comparaison se choisit, elle ne se tape pas
    if (q.reponse === "<" || q.reponse === ">") return format === "choix" ? { ...commun, format, choix: ["<", "=", ">"], bonne: q.reponse } : null;
    return numerique(format, r, { ...commun, reponse: q.reponse, pieges: q.pieges, check });
  },
});

/**
 * Fractions (CM2, dénominateurs ≤ 60). 1 : petits dénominateurs, même dénominateur, fraction unitaire.
 * 2 : niveau du programme (dénominateurs multiples). 3 : deux ou trois étapes, saisie.
 */
const fraction = (theme: fractions.Theme): Def => ({
  formats: theme === "droite" ? ["droite", "choix", "saisie"] : theme === "comparer" ? ["choix", "saisie", "ordre"] : ["choix", "saisie"],
  usuels: theme === "droite" ? [["droite", "choix"], ["droite", "choix", "saisie"], ["droite", "saisie"]] : theme === "comparer" ? [["choix"], ["choix"], ["saisie", "choix"]] : CHOIX_SAISIE,
  gen(d, format, r) {
    if (format === "ordre") {
      const base = pick(r, [2, 3, 4, 5]), den = base * [2, 3, 4][d - 1];
      const tirer = (): [number, string] => {
        if (d > 1 && r() < 0.4) { const n = int(r, 1, base * 2 - 1); return [(n * den) / base, `${n}/${base}`]; }
        const n = int(r, 1, den + 1); return [n, `${n}/${den}`];
      };
      const ranges = croissants(3, tirer);
      return rangement(r, { consigne: RANGE, explication: `Écris toutes les fractions avec le dénominateur ${den}, puis compare les numérateurs : ${ranges.join(" < ")}.`, cours: "fractions/comparer" }, ranges);
    }
    const q = fractions.makeQuestion(theme, r, d);
    const explication = `${q.aide} Réponse : ${q.reponse}.`;
    if (q.saisie === "point") {
      if (format !== "droite" || q.visuel?.type !== "droite") return null;
      return { format, consigne: q.consigne, den: q.visuel.den, max: q.visuel.max, k: Number(q.reponse.split("/")[0]), solution: q.reponse, explication, cours: q.cours };
    }
    if (format === "droite") return null;
    const commun = { consigne: q.consigne, visuel: q.visuel, explication, cours: q.cours };
    if (q.saisie === "choix") {
      if (format !== "choix") return null;
      const m = q.reponse.match(/^(\d+) et /);
      const choix = m ? [-1, 0, 1, 2].map((e) => `${+m[1] + e} et ${+m[1] + e + 1}`) : q.choix!;
      return { ...commun, format, choix, bonne: q.reponse };
    }
    // « la plus grande » : on choisit parmi les fractions de l'énoncé seulement
    const fixes = q.consigne.startsWith("Quelle est la plus grande") ? [q.reponse, ...q.pieges!] : undefined;
    const [n, den] = q.reponse.split("/").map(Number);
    const pieges = q.pieges ?? (q.visuel && q.visuel.type !== "droite" ? [`${den - n}/${den}`, `${n}/${den - n}`, `${den}/${n}`] : []);
    return numerique(format, r, { ...commun, reponse: q.reponse, pieges, fixes, clavier: q.saisie === "nombre" ? "nombre" : q.saisie === "mixte" ? "texte" : "fraction",
      // « entier + fraction » : un seul signe plus
      check: (s) => fractions.check(q, s) && s.split("+").length <= 2 });
  },
});

/** Problèmes. 1 : une opération. 2 : deux étapes (achats, proportionnalité, durées, monnaie). 3 : trois calculs ou plus, grands nombres. */
const probleme: Def = {
  formats: ["choix", "saisie"], usuels: CHOIX_SAISIE,
  gen(d, format, r) {
    const [p] = problemes.makeProblemes(1, problemes.TYPES.map((t) => t.id), r, d);
    return numerique(format, r, { consigne: p.question, enonce: p.enonce, explication: `${p.etapes.join(" ; ")}.`, cours: p.cours, reponse: p.reponse, pieges: p.pieges,
      unite: p.unite || undefined, clavier: p.reponse.includes("h") ? "texte" : "nombre", check: (s) => problemes.checkProbleme(p, s) });
  },
};

/** Géométrie et mesures. 1 : figures simples, angles francs, périmètre du carré. 2 : losange et triangles, angles proches de 90°, symétrie, rectangle. 3 : horloge, conversions à virgule, aires à plusieurs étapes. */
const geo: Def = {
  formats: ["choix", "saisie"], usuels: CHOIX_SAISIE,
  gen(d, format, r) {
    const themes: geometrie.Theme[] = d === 1 ? ["figures", "angles", "perimetre-aire"] : d === 2 ? geometrie.THEMES.map((t) => t.id) : ["angles", "conversions", "perimetre-aire"];
    const [q] = geometrie.makeGQ(1, themes, r, d);
    const commun = { consigne: q.consigne, enonce: q.enonce, explication: `${q.aide} Réponse : ${q.reponse}${q.unite ? ` ${q.unite}` : ""}.`, cours: q.cours };
    if (q.choix) return format === "choix" ? { ...commun, format, choix: q.choix, bonne: q.reponse } : null;
    return numerique(format, r, { ...commun, reponse: q.reponse, pieges: q.pieges, unite: q.unite, check: (s) => geometrie.checkGQ(q, s) });
  },
};

// ---------- Histoire ----------

const GENRES: Record<Difficulte, histoire.Kind[]> = { 1: ["vf", "qcm"], 2: ["qcm", "vocab"], 3: ["date", "qui"] };

/** Histoire. 1 : vrai ou faux et questions à deux réponses, frise de 3. 2 : questions et vocabulaire à quatre réponses, frise de 4. 3 : dates, « qui suis-je ? », année à écrire, frise de 5. */
const histo = (theme: histoire.ThemeId): Def => ({
  formats: ["choix", "saisie", "ordre"], usuels: [["choix"], ["choix", "ordre"], ["saisie", "ordre", "choix"]],
  gen(d, format, r) {
    if (format === "ordre") {
      const annees = new Set<number>(), tires: histoire.Repere[] = [];
      for (const x of shuffle(r, histoire.REPERES.filter((y) => y.theme === theme && y.frise))) {
        if (tires.length < d + 2 && !annees.has(Math.floor(x.ordre))) { annees.add(Math.floor(x.ordre)); tires.push(x); }
      }
      if (tires.length < d + 2) return null;
      tires.sort((a, b) => a.ordre - b.ordre);
      return rangement(r, { consigne: "Range les événements du plus ancien au plus récent.", explication: `${tires.map((x) => `${x.date} : ${x.texte}`).join(" → ")}.`, cours: tires[0].cours }, tires.map((x) => x.texte));
    }
    if (format === "saisie") {
      if (d < 3) return null;
      const x = pick(r, histoire.REPERES.filter((y) => y.theme === theme));
      const annee = x.periode ? null : x.date.match(/^\D*(?:\d{1,2}\D+)*(\d{4})$/)?.[1];
      // un texte qui cite une autre année (l'euro : 2000 et 2002) rendrait la question ambiguë
      if (!annee || /\d{4}/.test(x.texte)) return null;
      return { format, clavier: "nombre", consigne: "En quelle année ? Écris l'année.", enonce: x.texte, bonne: annee, check: (s) => s.trim() === annee, explication: `${x.date} : ${x.texte}.`, cours: x.cours, cle: x.id };
    }
    if (format !== "choix") return null;
    const q = histoire.makeQuestion(pick(r, GENRES[d]), [theme], r);
    if (q?.type !== "choix") return null;
    // au niveau 1, une question à quatre réponses n'en garde que deux
    const choix = d === 1 && q.choix.length > 2 ? [q.bonne, pick(r, q.choix.filter((c) => c !== q.bonne))] : q.choix;
    return { format, consigne: q.consigne, enonce: q.enonce, indices: q.indices, choix, bonne: q.bonne, explication: q.expl, cours: q.cours };
  },
});

// ---------- Anglais ----------

/** Mauvaises réponses d'anglais : les erreurs fréquentes. Les réponses justes sont retirées ensuite. */
function fauxAnglais(q: anglais.Question, bonne: string): string[] {
  if (q.kind === "reponse") {
    const pr = bonne.split(/[ ']/)[0];
    const verbes = q.theme === "be" ? ["am", "is", "are", "isn't", "aren't", "do"] : q.theme === "can" ? ["cans", "do", "does", "can", "can't", "don't"] : ["has", "have", "do", "does", "is", "hasn't", "haven't", "doesn't", "don't"];
    const negatif = q.phrase.includes(" No, ");
    return verbes.filter((v) => /n't/.test(v) === negatif || (q.theme !== "be" && v === "cans")).map((v) => `${pr} ${v}`).concat(`${pr === "he" ? "she" : "he"} ${bonne.slice(pr.length + 1)}`);
  }
  const got = q.consigne.includes("got");
  if (q.theme === "be") return { affirmatif: ["am", "is", "are", "be"], negatif: ["am not", "isn't", "aren't", "don't be", "not is"], question: ["Am", "Is", "Are", "Do", "Does"] }[q.kind];
  if (q.theme === "can") return { affirmatif: ["can", "can't", "cans", "can to"], negatif: ["can't", "don't can", "can't to", "cans not"], question: ["Can", "Do", "Does", "Cans"] }[q.kind];
  if (got) return { affirmatif: ["have got", "has got", "haves got", "is got"], negatif: ["haven't got", "hasn't got", "don't got", "isn't got"], question: ["Have", "Has", "Is", "Do", "Are"] }[q.kind];
  return { affirmatif: ["have", "has", "haves", "is", "having"], negatif: ["don't have", "doesn't have", "haven't have", "doesn't has", "not have"], question: ["Do", "Does", "Is", "Are", "Has"] }[q.kind];
}

/** Anglais. 1 : phrases affirmatives (pour can : choisir can ou can't d'après la réponse Yes ou No). 2 : négatif et question. 3 : réponse courte (comprendre la question, puis répondre). */
const langue = (theme: anglais.Theme): Def => ({
  formats: ["choix", "saisie"], usuels: CHOIX_SAISIE,
  gen(d, format, r) {
    const genres: anglais.Kind[] = d === 1 ? ["affirmatif"] : d === 2 ? ["negatif", "question"] : ["reponse"];
    const q = anglais.makeQuestion(theme, pick(r, genres), r);
    const bonne = q.kind === "affirmatif" ? q.answers[0] : (q.answers.find((a) => a.includes("n't")) ?? q.answers[0]);
    const commun = { consigne: q.consigne, enonce: q.phrase, explication: `${q.reponse} ${q.regle}`, cours: q.cours };
    if (format === "saisie") return { ...commun, format, clavier: "texte", bonne, check: (s) => anglais.check(q, s) };
    const faux = [...new Set(fauxAnglais(q, bonne))].filter((c) => !anglais.check(q, c));
    return { ...commun, format: "choix", bonne, choix: [bonne, ...shuffle(r, faux).slice(0, 3)] };
  },
});

// ---------- Sujets de la 0.3 ----------

/** Les générateurs de la 0.3 rendent tous la même forme de tirage : à choisir, ou à écrire. */
const tire = (gen: Generateur, usuels: Def["usuels"] = CHOIX_SAISIE): Def => ({
  formats: ["choix", "saisie"], usuels,
  gen(d, format, r) {
    const t = gen(d, r);
    const commun = { consigne: t.consigne, enonce: t.enonce, visuel: t.visuel, explication: t.explication, cours: t.cours };
    if (format === "saisie") {
      if (t.saisie === false) return null;
      return { ...commun, format, clavier: t.clavier ?? "nombre", bonne: t.reponse, check: t.check ?? ((s) => calcul.norm(s) === calcul.norm(t.reponse)) };
    }
    return { ...commun, format: "choix", bonne: t.reponse, choix: t.choix ?? [t.reponse, ...distracteurs(t.reponse, t.pieges ?? [], r)] };
  },
});

// ---------- Série ----------

const DEFS: Record<Sujet, Def> = {
  conjugaison, natures, fonctions, homophones, fautes,
  mental: calculs("mental"), operations: calculs("operations"), decimaux: calculs("decimaux", true), "grands-nombres": calculs("grands-nombres", true),
  problemes: probleme, geometrie: geo,
  "fractions-lire": fraction("lire"), "fractions-droite": fraction("droite"), "fractions-entier": fraction("entier"),
  "fractions-comparer": fraction("comparer"), "fractions-calculer": fraction("calculer"), "fractions-quantite": fraction("quantite"),
  "histoire-t1": histo("t1"), "histoire-t2": histo("t2"), "histoire-t3": histo("t3"), "histoire-t4": histo("t4"), "histoire-t5": histo("t5"), "histoire-t6": histo("t6"),
  be: langue("be"), have: langue("have"), can: langue("can"),
  donnees: tire(donnees), multiples: tire(multiples, [["choix"], ["choix", "saisie"], ["choix", "saisie"]]), "decimaux-calcul": tire(decimauxCalcul),
  "plus-que-parfait": tire(plusQueParfait), participe: tire(participe),
};
export const SUJETS = Object.keys(DEFS) as Sujet[];
export const formatsDe = (sujet: Sujet): Format[] => DEFS[sujet].formats;

type Options = { difficulte: Difficulte; n: number; rng?: Rng; formats?: Format[]; /** Questions déjà posées, complétée au passage. */ vues?: Set<string> };

/** Série mêlant plusieurs sujets à parts égales, sans doublon. Lève une erreur si elle ne peut pas atteindre `n` questions. */
export function genererSerie({ sujets, difficulte, n, rng = Math.random, formats, vues = new Set() }: Options & { sujets: Sujet[] }): Question[] {
  let actifs = shuffle(rng, sujets).map((s) => {
    const def = DEFS[s];
    return { def, formats: formats ? def.formats.filter((f) => formats.includes(f)) : def.usuels[difficulte - 1] };
  }).filter((a) => a.formats.length);
  const out: Question[] = [];
  for (let tour = 0; out.length < n && actifs.length; tour++) {
    const a = actifs[tour % actifs.length];
    let trouve = false;
    for (let essai = 0; essai < 300 && !trouve; essai++) {
      const b = a.def.gen(difficulte, pick(rng, a.formats), rng);
      if (!b) continue;
      const cle = b.cle ?? JSON.stringify([b.consigne, b.enonce, b.indices, b.visuel, b.format === "mots" && b.mots, b.format === "droite" && b.den]);
      if (vues.has(cle)) continue;
      vues.add(cle);
      out.push(finir(b, difficulte, rng));
      trouve = true;
    }
    if (!trouve) actifs = actifs.filter((x) => x !== a);
  }
  if (out.length < n) throw new Error(`Impossible de préparer ${n} questions (${sujets.join(", ")}, difficulté ${difficulte}).`);
  return shuffle(rng, out);
}

/** Examen d'un professeur : les bases (★) d'abord, puis le niveau du CM2 (★★), sans doublon entre les deux. */
export function genererExamen(sujets: Sujet[], rng: Rng = Math.random): Question[] {
  const vues = new Set<string>();
  // le tour de rôle des sujets garantit à la grammaire une nature et une fonction dès les trois premières
  return ([[1, 3], [2, 5]] as const).flatMap(([difficulte, n]) => genererSerie({ sujets, difficulte, n, rng, vues }));
}

export function genererQuestions({ sujet, ...opts }: Options & { sujet: string }): Question[] {
  if (!Object.hasOwn(DEFS, sujet)) throw new Error(`Sujet inconnu : ${sujet}`);
  return genererSerie({ ...opts, sujets: [sujet as Sujet] });
}
