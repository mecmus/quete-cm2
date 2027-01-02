/**
 * Données (CM2) : tableau, diagramme en barres, courbe et diagramme circulaire, avec les nombres du monde du jeu.
 * ★ lire une valeur ; ★★ comparer, écart, total ; ★★★ deux étapes.
 * Chaque valeur d'un graphique tombe sur une graduation ou à mi-chemin. Le circulaire se lit en huitièmes.
 */
import type { Visuel } from "../contract";
import type { Rng } from "./calcul";
import { type Generateur, int, majuscule, melange, pick, type Tirage } from "./tirage";

const JOURS = ["lundi", "mardi", "mercredi", "jeudi"];
/** Espace insécable : « 12 h » ne se coupe pas en fin de ligne. */
const HEURES = [9, 10, 11, 12, 13].map((h) => `${h}\u00a0h`);
const COURS = "geometrie/donnees";
const CONSIGNE = (objet: string) => `Regarde bien ${objet}, puis réponds à la question.`;

/** Des quantités comptées chaque jour. `fait` complète « Combien de skieurs … lundi ? ». */
const COMPTES = [
  { titre: "Skieurs montés au sommet", unite: "skieurs", de: "de skieurs", fait: "sont montés au sommet" },
  { titre: "Bateaux entrés au port", unite: "bateaux", de: "de bateaux", fait: "sont entrés au port" },
  { titre: "Pommes cueillies au village", unite: "pommes", de: "de pommes", fait: "ont été cueillies" },
  { titre: "Luges prêtées au refuge", unite: "luges", de: "de luges", fait: "ont été prêtées" },
];
/** Tableaux à deux colonnes. `quoi` complète « Combien … lundi ? ». */
const TABLEAUX: { titre: string; unite: string; colonnes: string[]; quoi: string[]; moment?: string[] }[] = [
  { titre: "Pommes cueillies au village", unite: "pommes", colonnes: ["Rouges", "Vertes"], quoi: ["de pommes rouges ont été cueillies", "de pommes vertes ont été cueillies"] },
  { titre: "Bateaux entrés au port", unite: "bateaux", colonnes: ["Voiliers", "Barques"], quoi: ["de voiliers sont entrés au port", "de barques sont entrées au port"] },
  { titre: "Skieurs montés au sommet", unite: "skieurs", colonnes: ["Matin", "Après-midi"], quoi: ["de skieurs sont montés au sommet", "de skieurs sont montés au sommet"], moment: [" matin", " après-midi"] },
];
/** Des relevés heure par heure. `ecart` demande la différence entre la plus grande valeur (`a`) et la plus petite (`b`). */
const COURBES = [
  { titre: "Température au village", unite: "°C", pas: 2, quand: "fait-il le plus chaud", moins: "fait-il le plus froid",
    ecart: (a: string, b: string) => `De combien de degrés fait-il plus chaud à ${a} qu'à ${b} ?` },
  { titre: "Skieurs présents sur la piste", unite: "skieurs", pas: 10, quand: "y a-t-il le plus de skieurs", moins: "y a-t-il le moins de skieurs",
    ecart: (a: string, b: string) => `Combien de skieurs y a-t-il de plus à ${a} qu'à ${b} ?` },
  { titre: "Bateaux présents au port", unite: "bateaux", pas: 2, quand: "y a-t-il le plus de bateaux", moins: "y a-t-il le moins de bateaux",
    ecart: (a: string, b: string) => `Combien de bateaux y a-t-il de plus à ${a} qu'à ${b} ?` },
];
const CERCLES = [
  { titre: "Fruits du panier de Mamie Rose", unite: "fruits", noms: ["pommes", "poires", "prunes", "noix"] },
  { titre: "Bateaux amarrés au port", unite: "bateaux", noms: ["voiliers", "barques", "radeaux", "canots"] },
  { titre: "Animaux du troupeau de Bréva", unite: "animaux", noms: ["moutons", "chèvres", "vaches", "ânes"] },
];
/** Partages d'un disque en huitièmes. */
const PARTAGES = [[4, 2, 2], [4, 2, 1, 1], [3, 3, 2], [3, 2, 2, 1], [4, 3, 1], [2, 2, 2, 2], [5, 2, 1], [3, 3, 1, 1]];

const s = (n: number) => String(n);
/** « de pommes », « d'ânes ». */
const de = (nom: string) => (/^[aâàeéèiîouû]/i.test(nom) ? `d'${nom}` : `de ${nom}`);
const somme = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** `n` valeurs différentes, sur les graduations ou à mi-chemin. */
function valeurs(r: Rng, n: number, pas: number): number[] {
  return melange(r, Array.from({ length: 12 }, (_, i) => ((i + 1) * pas) / 2)).slice(0, n);
}

type Serie = { nom: string; valeur: number }[];
const graphique = (type: "barres" | "courbe", titre: string, unite: string, pas: number, series: Serie): Visuel =>
  ({ type, titre, unite, pas, max: pas * 6, series });

/** Des quantités par jour, montrées en barres ou en tableau à une colonne. */
function comptes(r: Rng, forme?: "barres" | "tableau") {
  const c = pick(r, COMPTES), pas = pick(r, [2, 10, 20]);
  const v = valeurs(r, 4, pas);
  const type = forme ?? pick(r, ["barres", "tableau"] as const);
  const visuel: Visuel = type === "barres"
    ? graphique("barres", c.titre, c.unite, pas, JOURS.map((nom, i) => ({ nom, valeur: v[i] })))
    : { type: "tableau", titre: c.titre, entetes: ["Jour", majuscule(c.unite)], lignes: JOURS.map((j, i) => [majuscule(j), s(v[i])]) };
  return { c, v, pas, visuel, objet: type === "barres" ? "le diagramme en barres" : "le tableau" };
}

const question = (objet: string, enonce: string, visuel: Visuel, reponse: number | string, explication: string, autres: Partial<Tirage> = {}): Tirage =>
  ({ consigne: CONSIGNE(objet), enonce: enonce.replace(" ?", "\u00a0?"), visuel, reponse: String(reponse), explication, cours: COURS, ...autres });

// ---------- ★ : lire une valeur ----------

function lireBarres(r: Rng): Tirage {
  const { c, v, pas, visuel, objet } = comptes(r, "barres"), i = int(r, 0, 3);
  return question(objet, `Combien ${c.de} ${c.fait} ${JOURS[i]} ?`, visuel, v[i],
    `Repère la barre du ${JOURS[i]}, puis suis son sommet jusqu'aux nombres à gauche : on lit ${v[i]}.`,
    // les barres voisines, ou la graduation d'à côté
    { pieges: [s(v[(i + 1) % 4]), s(v[(i + 3) % 4]), s(v[i] + pas / 2), s(v[i] + pas)] });
}

function lireTableau(r: Rng): Tirage {
  const t = pick(r, TABLEAUX), i = int(r, 0, 3), k = int(r, 0, 1);
  const cases = melange(r, Array.from({ length: 40 }, (_, n) => n + 6)).slice(0, 8);
  const visuel: Visuel = { type: "tableau", titre: t.titre, entetes: ["Jour", ...t.colonnes], lignes: JOURS.map((j, l) => [majuscule(j), s(cases[2 * l]), s(cases[2 * l + 1])]) };
  const v = cases[2 * i + k];
  return question("le tableau", `Combien ${t.quoi[k]} ${JOURS[i]}${t.moment?.[k] ?? ""} ?`, visuel, v,
    `Suis la ligne du ${JOURS[i]} jusqu'à la colonne « ${t.colonnes[k]} » : ${v}.`,
    { pieges: [s(cases[2 * i + 1 - k]), s(cases[2 * ((i + 1) % 4) + k]), s(cases[2 * ((i + 3) % 4) + k])] });
}

// ---------- ★★ : comparer, écart, total ----------

function extreme(r: Rng): Tirage {
  const plus = r() < 0.5;
  if (r() < 0.5) {
    const { c, v, visuel, objet } = comptes(r);
    const cible = (plus ? Math.max : Math.min)(...v), jour = JOURS[v.indexOf(cible)];
    return question(objet, `Quel jour y a-t-il eu le ${plus ? "plus" : "moins"} ${c.de} ?`, visuel, jour,
      `Compare les quatre jours : le ${plus ? "plus grand" : "plus petit"} nombre est ${cible}, celui du ${jour}.`, { choix: [...JOURS], saisie: false });
  }
  const c = pick(r, COURBES), v = valeurs(r, 5, c.pas);
  const cible = (plus ? Math.max : Math.min)(...v), heure = HEURES[v.indexOf(cible)];
  return question("la courbe", `À quelle heure ${plus ? c.quand : c.moins} ?`, graphique("courbe", c.titre, c.unite, c.pas, HEURES.map((nom, i) => ({ nom, valeur: v[i] }))), heure,
    `Cherche le point le plus ${plus ? "haut" : "bas"} de la courbe : il est au-dessus de ${heure}.`,
    { choix: [heure, ...melange(r, HEURES.filter((h) => h !== heure)).slice(0, 3)], saisie: false });
}

function ecart(r: Rng): Tirage {
  if (r() < 0.5) {
    const { c, v, visuel, objet } = comptes(r);
    let [i, j] = melange(r, [0, 1, 2, 3]);
    if (v[i] < v[j]) [i, j] = [j, i];
    return question(objet, `Combien ${c.de} y a-t-il eu de plus ${JOURS[i]} que ${JOURS[j]} ?`, visuel, v[i] - v[j],
      `Lis les deux nombres, puis soustrais : ${v[i]} − ${v[j]} = ${v[i] - v[j]}.`, { pieges: [s(v[i] + v[j]), s(v[i]), s(v[j])] });
  }
  const c = pick(r, COURBES), v = valeurs(r, 5, c.pas);
  let [i, j] = melange(r, [0, 1, 2, 3, 4]);
  if (v[i] < v[j]) [i, j] = [j, i];
  return question("la courbe", c.ecart(HEURES[i], HEURES[j]),
    graphique("courbe", c.titre, c.unite, c.pas, HEURES.map((nom, k) => ({ nom, valeur: v[k] }))), v[i] - v[j],
    `À ${HEURES[i]} : ${v[i]}. À ${HEURES[j]} : ${v[j]}. Différence : ${v[i]} − ${v[j]} = ${v[i] - v[j]} ${c.unite}.`, { pieges: [s(v[i] + v[j]), s(v[i]), s(v[j])] });
}

function total(r: Rng): Tirage {
  const { c, v, visuel, objet } = comptes(r);
  const jours = melange(r, [0, 1, 2, 3]).slice(0, 3).sort();
  const res = somme(jours.map((i) => v[i])), [a, b, d] = jours.map((i) => JOURS[i]);
  return question(objet, `Combien ${c.de} y a-t-il eu en tout ${a}, ${b} et ${d} ?`, visuel, res,
    `Lis les trois nombres, puis additionne : ${jours.map((i) => v[i]).join(" + ")} = ${res}.`, { pieges: [s(somme(v)), s(res - v[jours[0]]), s(res + 10)] });
}

/** Un disque partagé : les parts en huitièmes et les effectifs correspondants. */
function cercle(r: Rng) {
  const c = pick(r, CERCLES), total = 8 * int(r, 2, 8);
  const partage = melange(r, pick(r, PARTAGES));
  const noms = melange(r, c.noms).slice(0, partage.length);
  const parts = partage.map((h, i) => {
    const d = h % 4 === 0 ? 4 : h % 2 === 0 ? 2 : 1;
    return { nom: noms[i], num: h / d, den: 8 / d };
  });
  const visuel: Visuel = { type: "circulaire", titre: c.titre, total, unite: c.unite, parts };
  return { c, total, parts, noms, effectifs: partage.map((h) => (total / 8) * h), visuel };
}
const lecture = (p: { nom: string; num: number; den: number }, total: number) =>
  `${p.nom} : ${p.num}/${p.den} de ${total}, soit ${(total / p.den) * p.num}`;

function partCercle(r: Rng): Tirage {
  const { total, parts, effectifs, visuel } = cercle(r), i = int(r, 0, parts.length - 1), p = parts[i];
  return question("le diagramme circulaire", `Combien y a-t-il ${de(p.nom)} ?`, visuel, effectifs[i], `${majuscule(lecture(p, total))}.`,
    { pieges: [s(total / p.den), s(total - effectifs[i]), s(total / 2), s(total / 4), s(total / 8)] });
}

// ---------- ★★★ : deux étapes ----------

function plusQue(r: Rng): Tirage {
  // les deux premiers jours réunis doivent dépasser le troisième
  let t = comptes(r);
  while (t.v[0] + t.v[1] <= t.v[2]) t = comptes(r);
  const { c, v, visuel, objet } = t, res = v[0] + v[1] - v[2];
  return question(objet, `Lundi et mardi réunis, combien ${c.de} y a-t-il eu de plus que mercredi ?`, visuel, res,
    `D'abord ${v[0]} + ${v[1]} = ${v[0] + v[1]}. Ensuite ${v[0] + v[1]} − ${v[2]} = ${res}.`, { pieges: [s(v[0] + v[1]), s(v[0] + v[1] + v[2]), s(Math.abs(v[0] - v[2]))] });
}

function objectif(r: Rng): Tirage {
  const { c, v, pas, visuel, objet } = comptes(r);
  const fait = somme(v), but = fait + int(r, 2, 9) * (pas === 2 ? 2 : 10);
  return question(objet, `L'objectif était de ${but} ${c.unite} de lundi à jeudi. Combien en a-t-il manqué pour l'atteindre ?`, visuel, but - fait,
    `D'abord le total : ${v.join(" + ")} = ${fait}. Ensuite ce qui manque : ${but} − ${fait} = ${but - fait}.`, { pieges: [s(fait), s(but - v[3]), s(but + fait)] });
}

function etendue(r: Rng): Tirage {
  if (r() < 0.5) {
    const { c, v, visuel, objet } = comptes(r), haut = Math.max(...v), bas = Math.min(...v);
    return question(objet, `Entre le jour où il y a eu le plus ${c.de} et le jour où il y en a eu le moins, quel est l'écart ?`, visuel, haut - bas,
      `Le plus : ${haut}. Le moins : ${bas}. Écart : ${haut} − ${bas} = ${haut - bas}.`, { pieges: [s(haut), s(haut + bas), s(Math.abs(v[3] - v[0]))] });
  }
  const c = pick(r, COURBES), v = valeurs(r, 5, c.pas), haut = Math.max(...v), bas = Math.min(...v);
  return question("la courbe", "Quel est l'écart entre le point le plus haut et le point le plus bas de la courbe ?",
    graphique("courbe", c.titre, c.unite, c.pas, HEURES.map((nom, i) => ({ nom, valeur: v[i] }))), haut - bas,
    `Point le plus haut : ${haut}. Point le plus bas : ${bas}. Écart : ${haut} − ${bas} = ${haut - bas}.`, { pieges: [s(haut), s(haut + bas), s(Math.abs(v[4] - v[0]))] });
}

function cercleEcart(r: Rng): Tirage {
  let t = cercle(r);
  while (new Set(t.effectifs).size < 2) t = cercle(r);
  const { total, parts, effectifs, visuel } = t;
  let [i, j] = melange(r, parts.map((_, k) => k));
  while (effectifs[i] === effectifs[j]) [i, j] = melange(r, parts.map((_, k) => k));
  if (effectifs[i] < effectifs[j]) [i, j] = [j, i];
  const res = effectifs[i] - effectifs[j];
  return question("le diagramme circulaire", `Combien y a-t-il ${de(parts[i].nom)} de plus que ${de(parts[j].nom)} ?`, visuel, res,
    `${majuscule(lecture(parts[i], total))}. ${majuscule(lecture(parts[j], total))}. Puis ${effectifs[i]} − ${effectifs[j]} = ${res}.`,
    { pieges: [s(effectifs[i]), s(effectifs[j]), s(effectifs[i] + effectifs[j])] });
}

function cercleReste(r: Rng): Tirage {
  const { c, total, parts, effectifs, visuel } = cercle(r), i = int(r, 0, parts.length - 1), res = total - effectifs[i];
  return question("le diagramme circulaire", `Combien ${de(c.unite)} ne sont pas des ${parts[i].nom} ?`, visuel, res,
    `${majuscule(lecture(parts[i], total))}. Puis on enlève du total : ${total} − ${effectifs[i]} = ${res}.`, { pieges: [s(effectifs[i]), s(total), s(total - total / parts[i].den)] });
}

const NIVEAUX = [
  [lireBarres, lireTableau],
  [extreme, ecart, total, partCercle],
  [plusQue, objectif, etendue, cercleEcart, cercleReste],
] as const;

export const donnees: Generateur = (d, r) => pick(r, NIVEAUX[d - 1])(r);
