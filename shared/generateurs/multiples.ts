/**
 * Multiples et diviseurs (CM2). ★ multiple de 2, 5 ou 10 ; ★★ multiple ou diviseur d'un nombre ≤ 10, et intrus ;
 * ★★★ diviseurs communs (nombres ≤ 30) et multiples communs (nombres < 15).
 */
import type { Rng } from "./calcul";
import { type Generateur, int, melange, pick, type Tirage } from "./tirage";

const COURS = "calcul/multiples";
const CONSIGNE = "Lis bien la question, puis réponds.";

const multipleDe = (n: number, k: number) => n % k === 0;
export const diviseurs = (n: number) => Array.from({ length: n }, (_, i) => i + 1).filter((d) => n % d === 0);
const pgcd = (a: number, b: number): number => (b ? pgcd(b, a % b) : a);
export const ppcm = (a: number, b: number) => (a * b) / pgcd(a, b);

const q = (enonce: string, reponse: number | string, explication: string, autres: Partial<Tirage> = {}): Tirage =>
  ({ consigne: CONSIGNE, enonce, reponse: String(reponse), explication, cours: COURS, ...autres });

/** `n` nombres différents entre `a` et `b` qui remplissent la condition. */
function tirer(r: Rng, n: number, a: number, b: number, garde: (x: number) => boolean): number[] {
  return melange(r, Array.from({ length: b - a + 1 }, (_, i) => a + i).filter(garde)).slice(0, n);
}
const liste = (xs: number[]) => {
  const t = [...xs].sort((a, b) => a - b).map(String);
  return `${t.slice(0, -1).join(", ")} et ${t[t.length - 1]}`;
};
/** Une question sur quatre nombres : l'énoncé les donne, les choix les reprennent. */
const parmi = (r: Rng, demande: string, bon: number, faux: number[], explication: string): Tirage =>
  q(`Voici quatre nombres : ${liste([bon, ...faux])}. ${demande}`, bon, explication, { choix: melange(r, [bon, ...faux]).map(String), saisie: false });

const CRITERES: Record<number, string> = {
  2: "Un multiple de 2 se termine par 0, 2, 4, 6 ou 8.",
  5: "Un multiple de 5 se termine par 0 ou 5.",
  10: "Un multiple de 10 se termine par 0.",
};

// ---------- ★ ----------

function critere(r: Rng): Tirage {
  const k = pick(r, [2, 5, 10]);
  const [bon] = tirer(r, 1, 11, 199, (x) => multipleDe(x, k));
  // piège : le bon chiffre des dizaines, pas celui des unités
  const faux = tirer(r, 3, 11, 199, (x) => !multipleDe(x, k));
  return parmi(r, `Lequel est un multiple de ${k} ?`, bon, faux, `${CRITERES[k]} C'est le cas de ${bon}.`);
}

function ouiNon(r: Rng): Tirage {
  const k = pick(r, [2, 5, 10]), oui = r() < 0.5;
  const [n] = tirer(r, 1, 11, 999, (x) => multipleDe(x, k) === oui && (oui || multipleDe(x, 5) || multipleDe(x, 2) || r() < 0.3));
  return q(`Le nombre ${n} est-il un multiple de ${k} ?`, oui ? "oui" : "non", `${CRITERES[k]} ${n} se termine par ${n % 10}.`, { choix: ["oui", "non"], saisie: false });
}

// ---------- ★★ ----------

function multiple(r: Rng): Tirage {
  const k = int(r, 3, 9), n = k * int(r, 3, 10);
  const faux = tirer(r, 3, Math.max(2, n - k), n + k, (x) => !multipleDe(x, k));
  return parmi(r, `Lequel est un multiple de ${k} ?`, n, faux, `${n} = ${k} × ${n / k} : il est dans la table de ${k}.`);
}

function diviseur(r: Rng): Tirage {
  const n = pick(r, [18, 20, 24, 28, 30, 32, 35, 36, 40, 42, 45, 48, 54, 56, 63, 64, 70, 72, 80, 90]);
  const bon = pick(r, diviseurs(n).filter((x) => x > 1 && x <= 10));
  const [a, b] = tirer(r, 2, 3, 10, (x) => !multipleDe(n, x));
  // confusion fréquente : prendre un multiple pour un diviseur
  return parmi(r, `Lequel est un diviseur de ${n} ?`, bon, [a, b, n * 2], `${n} : ${bon} = ${n / bon}, et il ne reste rien.`);
}

function intrus(r: Rng): Tirage {
  const k = int(r, 3, 9);
  const bons = tirer(r, 3, 2, 10, () => true).map((x) => x * k);
  const [faux] = tirer(r, 1, 2 * k, 10 * k, (x) => !multipleDe(x, k));
  return parmi(r, `Trois sont des multiples de ${k}. Lequel est l'intrus ?`, faux, bons, `${faux} n'est pas dans la table de ${k} : ${liste(bons)} y sont.`);
}

function entre(r: Rng): Tirage {
  const k = int(r, 4, 9), n = k * int(r, 3, 10);
  // les bornes ne sont pas des multiples : un seul nombre convient
  const bas = n - int(r, 1, k - 1), haut = n + int(r, 1, k - 1);
  return q(`Quel multiple de ${k} se trouve entre ${bas} et ${haut} ?`, n, `${k} × ${n / k} = ${n}, et ${n} est bien entre ${bas} et ${haut}.`,
    { pieges: [String(n + k), String(n - k), String(bas + 1), String(haut - 1)] });
}

// ---------- ★★★ ----------

/** Deux nombres jusqu'à 30 qui ont au moins un diviseur commun autre que 1. */
function paire(r: Rng): [number, number] {
  for (;;) {
    const a = int(r, 6, 30), b = int(r, 6, 30);
    if (a !== b && pgcd(a, b) > 1) return [a, b];
  }
}
const communs = (a: number, b: number) => diviseurs(a).filter((d) => b % d === 0);
const detail = (a: number, b: number) => `Diviseurs de ${a} : ${diviseurs(a).join(", ")}. Diviseurs de ${b} : ${diviseurs(b).join(", ")}. En commun : ${communs(a, b).join(", ")}.`;

function diviseurCommun(r: Rng): Tirage {
  for (;;) {
    const [a, b] = paire(r);
    const bon = pick(r, communs(a, b).filter((d) => d > 1));
    // d'abord les nombres qui ne divisent que l'un des deux
    const seuls = [...diviseurs(a), ...diviseurs(b)].filter((d) => d > 1 && (a % d !== 0 || b % d !== 0));
    const faux = [...new Set(melange(r, seuls))].slice(0, 3);
    if (faux.length === 3) return q(`Lequel de ces nombres divise à la fois ${a} et ${b} : ${liste([bon, ...faux])} ?`, bon, detail(a, b), { choix: [bon, ...faux].map(String), saisie: false });
  }
}

function plusGrandDiviseur(r: Rng): Tirage {
  const [a, b] = paire(r), res = pgcd(a, b);
  return q(`Quel est le plus grand diviseur commun à ${a} et ${b} ?`, res, detail(a, b),
    { pieges: [...communs(a, b).filter((d) => d !== res), ...diviseurs(a).filter((d) => b % d !== 0), Math.min(a, b), ppcm(a, b)].map(String) });
}

function combienDeDiviseurs(r: Rng): Tirage {
  const [a, b] = paire(r), res = communs(a, b).length;
  return q(`Combien de diviseurs communs ont les nombres ${a} et ${b} ? Compte aussi le nombre 1.`, res, detail(a, b),
    { pieges: [res - 1, res + 1, diviseurs(a).length, diviseurs(b).length, res + 2].map(String) });
}

function multipleCommun(r: Rng): Tirage {
  const a = int(r, 2, 14);
  let b = int(r, 2, 14);
  while (a === b) b = int(r, 2, 14);
  const res = ppcm(a, b), table = (n: number) => Array.from({ length: res / n }, (_, i) => (i + 1) * n).join(", ");
  return q(`Quel est le plus petit multiple commun à ${a} et ${b}, sans compter 0 ?`, res,
    `Multiples de ${a} : ${table(a)}. Multiples de ${b} : ${table(b)}. Le premier en commun est ${res}.`,
    // le produit (pas toujours le plus petit), la somme, le multiple suivant
    { pieges: [a * b, a + b, res * 2, Math.max(a, b), res + a].map(String) });
}

const NIVEAUX = [
  [critere, ouiNon],
  [multiple, diviseur, intrus, entre],
  [diviseurCommun, plusGrandDiviseur, combienDeDiviseurs, multipleCommun, multipleCommun],
] as const;

export const multiples: Generateur = (d, r) => pick(r, NIVEAUX[d - 1])(r);
