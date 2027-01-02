/**
 * Plus-que-parfait, déduit des tables : auxiliaire à l'imparfait + participe du passé composé. Aucune forme écrite
 * de mémoire. ★ être, avoir et 1er groupe ; ★★ 1er et 2e groupes, aller, faire ; ★★★ 3e groupe du programme et
 * forme négative.
 */
import { type Verb, VERBS } from "./conjugaison";
import { type Generateur, melange, pick, int } from "./tirage";

const COURS = "conjugaison/plus-que-parfait";
const PRONOMS = ["je", "tu", "il", "nous", "vous", "ils"];
const verbe = (infinitif: string) => VERBS.find((v) => v.infinitive === infinitif)!;
const ETRE = verbe("être"), AVOIR = verbe("avoir");

/** « sommes allés » → auxiliaire être, participe « allés ». */
export function composants(v: Verb, personne: number): { aux: Verb; participe: string } {
  const [present, participe] = v.forms["Passé composé"][personne].split(" ");
  return { aux: ETRE.forms["Présent"][personne] === present ? ETRE : AVOIR, participe };
}

const assembler = (auxiliaire: string, participe: string, negatif: boolean) =>
  (negatif ? `n'${auxiliaire} pas ${participe}` : `${auxiliaire} ${participe}`);

export function formePQP(v: Verb, personne: number, negatif = false): string {
  const { aux, participe } = composants(v, personne);
  return assembler(aux.forms["Imparfait"][personne], participe, negatif);
}

/** Toutes les écritures justes : avec être, « je », « tu », « nous », « vous » peuvent être féminins, « vous » singulier. */
export function formesAcceptees(v: Verb, personne: number, negatif: boolean): string[] {
  const { aux, participe } = composants(v, personne);
  const auxiliaire = aux.forms["Imparfait"][personne];
  let participes = [participe];
  if (aux === ETRE) {
    const s = composants(v, 0).participe;
    const p = composants(v, 3).participe;
    if (personne === 0 || personne === 1) participes = [s, `${s}e`];
    if (personne === 3) participes = [p, `${s}es`];
    if (personne === 4) participes = [p, `${s}es`, s, `${s}e`];
  }
  return participes.map((x) => assembler(auxiliaire, x, negatif));
}

const norm = (s: string) => s.normalize("NFC").replace(/’/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
/** La forme seule, ou précédée du pronom demandé (et de lui seul). */
const sansPronom = (s: string, personne: number) =>
  norm(s).replace(new RegExp(`^(?:${personne === 0 ? "je |j' ?" : `${PRONOMS[personne]} `})`), "").replace(/^n' /, "n'");

const NIVEAUX: string[][] = [
  ["être", "avoir", "chanter", "jouer", "manger", "commencer", "appeler", "jeter", "acheter"],
  ["chanter", "jouer", "manger", "finir", "grandir", "choisir", "finir", "grandir", "choisir", "aller", "faire", "aller", "faire"],
  ["aller", "faire", "dire", "venir", "pouvoir", "voir", "vouloir", "prendre"],
];

export const plusQueParfait: Generateur = (d, r) => {
  const v = verbe(pick(r, NIVEAUX[d - 1])), personne = int(r, 0, 5), negatif = d === 3 && r() < 0.6;
  const forme = formePQP(v, personne, negatif);
  const acceptees = formesAcceptees(v, personne, negatif);
  const check = (s: string) => acceptees.some((f) => norm(f) === sansPronom(s, personne));
  const { aux, participe } = composants(v, personne);
  const pronom = personne === 0 ? (negatif ? "je " : "j'") : `${PRONOMS[personne]} `;

  // erreurs typiques : autre personne, passé composé, mauvais auxiliaire, négation mal placée, imparfait
  const autreAux = aux === ETRE ? AVOIR : ETRE;
  const autre = (personne + pick(r, [1, 2, 3, 4, 5])) % 6;
  const pieges = melange(r, [
    assembler(aux.forms["Présent"][personne], participe, negatif),
    assembler(autreAux.forms["Imparfait"][personne], participe, negatif),
    negatif ? `n'${aux.forms["Imparfait"][personne]} ${participe} pas` : v.forms["Imparfait"][personne],
  ]);
  // toujours une autre personne au même temps : sans lire le sujet, on ne peut pas deviner
  const voisin = formePQP(v, autre, negatif);
  const faux = [...new Set([voisin, ...pieges, ...[0, 1, 3, 4, 5].map((p) => formePQP(v, p, negatif))])].filter((f) => !check(f));

  return {
    consigne: `Conjugue « ${v.infinitive} » au plus-que-parfait${negatif ? ", à la forme négative" : ""}.`,
    enonce: personne === 0 && !negatif ? "je (ou j') …" : `${PRONOMS[personne]} …`,
    reponse: forme, choix: [forme, ...faux.slice(0, 3)], clavier: "texte", check, cours: COURS,
    explication: `${pronom}${forme}. Plus-que-parfait : « ${aux.infinitive} » à l'imparfait (${aux.forms["Imparfait"][personne]}) + participe passé (${participe}).${negatif ? " La négation « n'… pas » entoure l'auxiliaire." : ""}`,
  };
};
