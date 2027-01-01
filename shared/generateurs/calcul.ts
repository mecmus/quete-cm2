/** Générateurs d'exercices de calcul (CM2). Aléatoire injectable pour les tests. */
export type Rng = () => number;
export type Theme = "mental" | "operations" | "decimaux" | "fractions" | "grands-nombres";
export type Q = { theme: Theme; enonce: string; reponse: string; aide: string; cours: string; /** Erreurs typiques d'élève, pour fabriquer des choix. */ pieges?: string[] };
export type Niveau = 1 | 2 | 3;

export const THEMES: { id: Theme; label: string }[] = [
  { id: "mental", label: "Calcul mental" }, { id: "operations", label: "Opérations" },
  { id: "decimaux", label: "Nombres décimaux" }, { id: "fractions", label: "Fractions" }, { id: "grands-nombres", label: "Grands nombres" },
];

const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T,>(r: Rng, xs: T[]) => xs[Math.floor(r() * xs.length)];
/** Écrit un nombre à la française : espace des milliers, virgule décimale. */
export const fr = (n: number, dec = 0) => n.toLocaleString("fr-FR", { minimumFractionDigits: dec, maximumFractionDigits: dec }).replace(/\u202f|\u00a0/g, " ");
const trimDec = (s: string) => (s.includes(",") ? s.replace(/0+$/, "").replace(/,$/, "") : s);

const q = (theme: Theme, enonce: string, reponse: string, aide: string, pieges: string[] = []): Q => ({ theme, enonce, reponse, aide, cours: `calcul/${theme}`, pieges });
const nb = (...xs: number[]) => xs.filter((x) => x >= 0).map((x) => fr(x));
const dec = (x: number) => trimDec(fr(Math.round(x * 100) / 100, 2));
const decs = (...xs: number[]) => xs.filter((x) => x > 0).map(dec);
const voisins = (n: number) => nb(n + 10, n - 10, n + 100, n - 100, n + 1, n - 1);

/** Niveau 1 : une notion simple, petits nombres. */
const FACILE: Record<Theme, (r: Rng) => Q> = {
  mental: (r) => {
    const k = pick(r, ["table", "x10", "complement"]);
    if (k === "table") { const a = int(r, 2, 9), b = pick(r, [2, 3, 4, 5, 10]); return q("mental", `${a} × ${b} = ?`, String(a * b), "Récite la table.", nb(a * (b + 1), a * (b - 1), a + b)); }
    if (k === "x10") { const a = int(r, 2, 99); return q("mental", `${a} × 10 = ?`, fr(a * 10), "Multiplier un nombre entier par 10, c'est ajouter un zéro.", nb(a, a * 100, a + 10)); }
    const a = int(r, 1, 19); return q("mental", `${a} + ? = 20`, String(20 - a), "Compte à partir du nombre jusqu'à 20.", nb(20 + a, 21 - a, 19 - a, 10 - a));
  },
  operations: (r) => {
    if (r() < 0.5) { const a = int(r, 12, 89), b = int(r, 11, 99 - a < 11 ? 11 : 99 - a); return q("operations", `${a} + ${b} = ?`, fr(a + b), "Additionne les unités, puis les dizaines.", voisins(a + b)); }
    const a = int(r, 30, 99), b = int(r, 11, a - 5); return q("operations", `${a} − ${b} = ?`, fr(a - b), "Enlève les dizaines, puis les unités.", nb(a + b, a - b + 10, a - b - 10, a - b + 2));
  },
  decimaux: (r) => {
    const k = pick(r, ["+", "x10", "compare"]);
    const d = () => int(r, 11, 99) / 10;
    if (k === "+") { const a = d(), b = d(); return q("decimaux", `${fr(a, 1)} + ${fr(b, 1)} = ?`, dec(a + b), "Aligne les virgules.", decs(a + b + 1, a + b - 1, (a + b) * 10, a + b + 0.1)); }
    if (k === "x10") { const a = d(); return q("decimaux", `${fr(a, 1)} × 10 = ?`, dec(a * 10), "× 10 : chaque chiffre prend une valeur 10 fois plus grande.", decs(a, a * 100, a + 10)); }
    const a = d(); let b = d(); while (a === b) b = d();
    return q("decimaux", `Écris < ou > : ${fr(a, 1)} … ${fr(b, 1)}`, a < b ? "<" : ">", "Compare d'abord les parties entières, puis les dixièmes.");
  },
  fractions: (r) => { const den = pick(r, [2, 3, 4]), n = den * int(r, 2, 10); return q("fractions", `Combien font 1/${den} de ${n} ?`, String(n / den), `Partage ${n} en ${den} parts égales.`, nb(n - den, n * den, n / den + 1)); },
  "grands-nombres": (r) => {
    const n = int(r, 10_000, 999_999);
    const [nom, p] = pick(r, [["des unités", 0], ["des dizaines", 1], ["des centaines", 2], ["des unités de mille", 3], ["des dizaines de mille", 4]] as [string, number][]);
    const c = (i: number) => Math.floor(n / 10 ** i) % 10;
    return q("grands-nombres", `Dans ${fr(n)}, quel est le chiffre ${nom} ?`, String(c(p)), "Range les chiffres par classes de 3 : milliers | unités.", nb(c((p + 1) % 5), c((p + 2) % 5), c((p + 4) % 5), (c(p) + 1) % 10));
  },
};

/** Niveau 2 : le niveau attendu au CM2. */
const NORMAL: Record<Theme, (r: Rng) => Q> = {
  mental: (r) => {
    const k = pick(r, ["table", "x10", "div", "complement"]);
    if (k === "table") { const a = int(r, 3, 9), b = int(r, 6, 9); return q("mental", `${a} × ${b} = ?`, String(a * b), "Récite la table.", nb(a * (b + 1), a * (b - 1), (a + 1) * b, a + b)); }
    if (k === "x10") { const a = int(r, 2, 99), m = pick(r, [10, 100, 1000]); return q("mental", `${a} × ${fr(m)} = ?`, fr(a * m), `Multiplier par ${fr(m)}, c'est ajouter ${String(m).length - 1} zéro(s) à un nombre entier.`, nb(a * m * 10, (a * m) / 10, a + m)); }
    if (k === "div") { const b = int(r, 2, 9), x = int(r, 2, 9); return q("mental", `${b * x} : ${b} = ?`, String(x), `Cherche dans la table de ${b}.`, nb(x + 1, x - 1, b * x - b, b)); }
    const a = int(r, 1, 99); return q("mental", `${a} + ? = 100`, String(100 - a), "Complète d'abord jusqu'à la dizaine suivante, puis jusqu'à 100.", nb(110 - a, 90 - a, 100 + a));
  },
  operations: (r) => {
    const k = pick(r, ["+", "-", "×", ":"]);
    if (k === "+") { const a = int(r, 1000, 99999), b = int(r, 100, 9999); return q("operations", `${fr(a)} + ${fr(b)} = ?`, fr(a + b), "Pose l'opération : unités sous unités, n'oublie pas les retenues.", voisins(a + b)); }
    if (k === "-") { const a = int(r, 1000, 99999), b = int(r, 100, a - 1); return q("operations", `${fr(a)} − ${fr(b)} = ?`, fr(a - b), "Pose l'opération, le plus grand nombre en haut.", voisins(a - b)); }
    if (k === "×") { const a = int(r, 12, 999), b = int(r, 12, 99); return q("operations", `${fr(a)} × ${b} = ?`, fr(a * b), "Multiplie par les unités, puis par les dizaines (décale d'un rang), puis additionne.", nb(a * (b % 10) + a * Math.floor(b / 10), a * (b + 1), a * (b - 1), a * b + 100)); }
    const b = int(r, 2, 25), x = int(r, 11, 999); return q("operations", `${fr(b * x)} : ${b} = ?`, fr(x), "Division posée : combien de fois le diviseur dans les premiers chiffres ?", voisins(x));
  },
  decimaux: (r) => {
    const k = pick(r, ["+", "-", "x10", "compare"]);
    const d = () => int(r, 1, 9999) / 100;
    if (k === "+") { const a = d(), b = d(); return q("decimaux", `${fr(a, 2)} + ${fr(b, 2)} = ?`, dec(a + b), "Aligne les virgules.", decs(a + b + 1, a + b - 1, a + b + 0.1, (a + b) * 10)); }
    if (k === "-") { let a = d(), b = d(); if (b > a) [a, b] = [b, a]; return q("decimaux", `${fr(a, 2)} − ${fr(b, 2)} = ?`, dec(a - b), "Aligne les virgules ; complète avec des zéros si besoin.", decs(a + b, a - b + 1, a - b - 1, a - b + 0.1)); }
    if (k === "x10") { const a = d(), m = pick(r, [10, 100]); return q("decimaux", `${fr(a, 2)} × ${m} = ?`, dec(a * m), `× ${m} : chaque chiffre prend une valeur ${m} fois plus grande (la virgule « avance » de ${String(m).length - 1} rang).`, decs(a, (a * m) / 10, a * m * 10)); }
    const a = d(); let b = d(); while (a === b) b = d();
    return q("decimaux", `Écris < ou > : ${fr(a, 2)} … ${fr(b, 2)}`, a < b ? "<" : ">", "Compare d'abord les parties entières, puis les dixièmes, puis les centièmes.");
  },
  fractions: (r) => {
    const k = pick(r, ["of", "add", "dec"]);
    if (k === "of") { const den = pick(r, [2, 3, 4, 5, 10]), num = int(r, 1, den - 1), n = den * int(r, 2, 12); return q("fractions", `Combien font ${num}/${den} de ${n} ?`, String((n / den) * num), `Divise ${n} par ${den}, puis multiplie par ${num}.`, nb(n / den, n - (n / den) * num, n * num)); }
    if (k === "add") { const den = pick(r, [4, 5, 6, 8, 10]), a = int(r, 1, den - 1), b = int(r, 1, den - 1); return q("fractions", `${a}/${den} + ${b}/${den} = ?/${den}`, String(a + b), "Même dénominateur : on additionne les numérateurs.", nb(a * b, a + b + 1, Math.abs(a - b))); }
    const [f, v] = pick(r, [["1/2", "0,5"], ["1/4", "0,25"], ["3/4", "0,75"], ["1/10", "0,1"], ["7/10", "0,7"], ["1/100", "0,01"], ["35/100", "0,35"], ["3/2", "1,5"]]);
    return q("fractions", `Écris ${f} sous forme de nombre décimal.`, v, "1/10 = 0,1 ; 1/100 = 0,01 ; 1/2 = 0,5 ; 1/4 = 0,25.", [f.replace("/", ","), "0,2", "0,4", "2,5"]);
  },
  "grands-nombres": (r) => {
    const n = int(r, 1_000_000, 999_999_999);
    if (pick(r, ["chiffre", "arrondi"]) === "chiffre") {
      const [nom, p] = pick(r, [["des unités de mille", 3], ["des centaines de mille", 5], ["des millions", 6], ["des dizaines de millions", 7], ["des centaines", 2]] as [string, number][]);
      const c = (i: number) => Math.floor(n / 10 ** i) % 10;
      return q("grands-nombres", `Dans ${fr(n)}, quel est le chiffre ${nom} ?`, String(c(p)), "Range les chiffres par classes de 3 : millions | milliers | unités.", nb(c(p - 1), c(p + 1), c(p - 2), (c(p) + 1) % 10));
    }
    const a = Math.round(n / 1e6) * 1e6;
    return q("grands-nombres", `Arrondis ${fr(n)} au million le plus proche.`, fr(a), "Regarde le chiffre des centaines de mille : 5 ou plus → on arrondit au-dessus.", nb(a + 1e6, a - 1e6, Math.round(n / 1e5) * 1e5, Math.round(n / 1e3) * 1e3));
  },
};

/** Niveau 3 : plusieurs étapes et grands nombres. */
const EXPERT: Record<Theme, (r: Rng) => Q> = {
  mental: (r) => {
    const k = pick(r, ["deux", "dizaines", "complement"]);
    if (k === "deux") { const a = int(r, 3, 12), b = int(r, 3, 9), c = int(r, 11, 49); return q("mental", `${a} × ${b} + ${c} = ?`, String(a * b + c), "Fais d'abord la multiplication, puis l'addition.", nb(a * (b + c), a * b - c, a * (b + 1) + c, a + b + c)); }
    if (k === "dizaines") { const a = int(r, 2, 9) * 10, b = int(r, 2, 9) * 100; return q("mental", `${a} × ${fr(b)} = ?`, fr(a * b), "Multiplie les chiffres, puis ajoute tous les zéros.", nb((a * b) / 10, a * b * 10, a + b)); }
    const a = int(r, 101, 999); return q("mental", `${a} + ? = 1 000`, String(1000 - a), "Complète à la dizaine, puis à la centaine, puis à 1 000.", nb(1100 - a, 900 - a, 1010 - a));
  },
  operations: (r) => {
    if (r() < 0.5) { const a = int(r, 123, 999), b = int(r, 12, 99), c = int(r, 1000, 9999); return q("operations", `${a} × ${b} − ${fr(c)} = ?`, fr(a * b - c), "Calcule d'abord le produit, puis soustrais.", nb(a * b + c, a * b, a * b - c + 100, a * b - c - 1000)); }
    const a = int(r, 100_000, 900_000), b = int(r, 10_000, 99_999), c = int(r, 1000, 9999); return q("operations", `${fr(a)} + ${fr(b)} − ${fr(c)} = ?`, fr(a + b - c), "Calcule de gauche à droite.", nb(a + b + c, a - b - c, a + b - c + 1000, a + b - c - 100));
  },
  decimaux: (r) => {
    const d = () => int(r, 101, 9999) / 100;
    const a = d() + 100, b = d(), c = d();
    return q("decimaux", `${fr(a, 2)} − ${fr(b, 2)} + ${fr(c, 2)} = ?`, dec(a - b + c), "Calcule de gauche à droite en alignant les virgules.", decs(a - b - c, a + b + c, a - b + c + 1, a - b + c - 0.1));
  },
  fractions: (r) => NORMAL.fractions(r),
  "grands-nombres": (r) => {
    // des classes à compléter par des zéros
    const m = int(r, 2, 999), k = int(r, 1, 99), u = int(r, 1, 99);
    const n = m * 1e6 + k * 1e3 + u;
    if (r() < 0.5) return q("grands-nombres", `Écris en chiffres : ${m} millions ${k} mille ${u}.`, fr(n), "Trois chiffres par classe : on complète avec des zéros.", [`${m}${k}${u}`, ...nb(n + 1000 * 9, m * 1e6 + k + u * 1000, m * 1e5 + k * 1e3 + u)]);
    const cible = (m + 1) * 1e6, reste = cible - n;
    return q("grands-nombres", `${fr(n)} + ? = ${fr(cible)}`, fr(reste), "Complète d'abord les unités, puis la classe des mille.", nb(reste + 1000, reste - 1000, reste + 1_000_000));
  },
};

const GEN: Record<Niveau, Record<Theme, (r: Rng) => Q>> = { 1: FACILE, 2: NORMAL, 3: EXPERT };

export function makeQuestions(n: number, themes: Theme[], r: Rng = Math.random, niveau: Niveau = 2): Q[] {
  return Array.from({ length: n }, () => GEN[niveau][pick(r, themes)](r));
}

/** Compare la réponse en ignorant espaces, et en acceptant le point comme virgule. */
export const norm = (s: string) => s.replace(/\s|\u202f|\u00a0/g, "").replace(".", ",").replace(/^(\d+),?0*$/, "$1").replace(/(,\d*?)0+$/, "$1");
export const check = (q: Q, s: string) => norm(s) === norm(q.reponse);
