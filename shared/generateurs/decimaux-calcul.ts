/**
 * Calcul avec les nombres décimaux (CM2). ★ × ou : par 10 ; ★★ × ou : par 10, 100, 1 000 et décimal × un chiffre ;
 * ★★★ décimal × deux chiffres, division décimale par un chiffre, millièmes.
 * Les nombres sont comptés en millièmes (des entiers) : aucun arrondi, trois chiffres au plus après la virgule.
 */
import { fr, type Rng } from "./calcul";
import { type Generateur, int, pick, type Tirage } from "./tirage";

const COURS = "calcul/decimaux-operations";

/** Écrit un nombre donné en millièmes, sans zéro inutile. */
export const ecrire = (m: number) => fr(m / 1000, 3).replace(/,?0+$/, "");
/** Un nombre (en millièmes) avec exactement `rangs` chiffres après la virgule, le dernier non nul. */
function decimal(r: Rng, rangs: number, max: number): number {
  const pas = 10 ** (3 - rangs);
  for (;;) {
    const m = int(r, 1, (max * 1000) / pas) * pas;
    if (rangs === 0 || m % (pas * 10) !== 0) return m;
  }
}
const q = (enonce: string, res: number, explication: string, pieges: number[]): Tirage =>
  ({ consigne: "Calcule.", enonce, reponse: ecrire(res), explication, cours: COURS, pieges: pieges.filter((x) => x > 0 && Number.isInteger(x)).map(ecrire) });

const RANGS: Record<number, string> = { 10: "d'un rang", 100: "de deux rangs", 1000: "de trois rangs" };

/** × ou : par une puissance de dix, sur un nombre en millièmes (le résultat reste entier en millièmes). */
function parDix(r: Rng, facteur: number, rangsMax: number): Tirage {
  const fois = r() < 0.5;
  for (;;) {
    const a = decimal(r, int(r, fois ? 1 : 0, 2), pick(r, [10, 100, 1000]));
    const res = fois ? a * facteur : a / facteur;
    // ni résultat à plus de `rangsMax` chiffres après la virgule, ni nombres démesurés
    if (res % 10 ** (3 - rangsMax) !== 0 || res >= 100_000_000) continue;
    const ecrit = ecrire(a);
    return q(`${ecrit} ${fois ? "×" : ":"} ${fr(facteur)} = ?`, res,
      `${fois ? "Multiplier" : "Diviser"} par ${fr(facteur)} : chaque chiffre prend une valeur ${fr(facteur)} fois plus ${fois ? "grande" : "petite"}, il se décale ${RANGS[facteur]}.`,
      // sens inversé, un rang de trop ou de moins, zéro ajouté derrière la virgule
      [fois ? a / facteur : a * facteur, res * 10, res / 10, a]);
  }
}

function fois(r: Rng, rangs: number, maxA: number, minB: number, maxB: number): Tirage {
  const a = decimal(r, rangs, maxA), b = int(r, minB, maxB), res = a * b;
  const entier = a - (a % 1000);
  return q(`${ecrire(a)} × ${b} = ?`, res,
    `Calcule ${ecrire(a).replace(",", "").replace(/^0+/, "")} × ${b} sans la virgule. Place ensuite la virgule pour garder ${rangs} chiffre${rangs > 1 ? "s" : ""} après elle${res % 10 ** (4 - rangs) === 0 ? ", puis enlève les zéros inutiles" : ""}.`,
    // virgule mal placée, ou seule une des deux parties multipliée
    [res * 10, res / 10, entier * b + (a % 1000), entier + (a % 1000) * b, a + b * 1000]);
}

/** Division exacte dont le quotient a une virgule ; dividende entier ou décimal. */
function quotient(r: Rng): Tirage {
  const entier = r() < 0.5;
  for (;;) {
    const b = int(r, 2, 9);
    const res = decimal(r, pick(r, [1, 2, 3]), entier ? 20 : 10), a = res * b;
    if ((a % 1000 === 0) !== entier) continue;
    return q(`${ecrire(a)} : ${b} = ?`, res,
      `Pose la division. Quand tu passes aux dixièmes, mets la virgule au quotient. Vérifie : ${ecrire(res)} × ${b} = ${ecrire(a)}.`,
      // virgule oubliée ou mal placée, reste collé derrière la virgule
      [res * 10, res / 10, Math.floor(res / 1000) * 1000 + ((a % (b * 1000)) / 1000) * 100, res * 100]);
  }
}

export const decimauxCalcul: Generateur = (d, r) => {
  if (d === 1) return parDix(r, 10, 2);
  if (d === 2) return r() < 0.5 ? parDix(r, pick(r, [10, 100, 1000]), 2) : fois(r, pick(r, [1, 2]), 50, 2, 9);
  const k = pick(r, ["fois", "division", "milliemes"] as const);
  if (k === "fois") return fois(r, pick(r, [1, 2]), 50, 12, 99);
  if (k === "division") return quotient(r);
  return fois(r, 3, 10, 2, 99);
};
