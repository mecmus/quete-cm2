/**
 * Participe passé (CM2). ★ choisir l'auxiliaire du passé composé ; ★★ accord avec le sujet (être) ;
 * ★★★ être ou avoir mêlés, dont l'accord avec le COD placé avant, dans des cas simples.
 * Le genre et le nombre du sujet sont toujours donnés par l'énoncé.
 */
import { VERBS } from "./conjugaison";
import type { Rng } from "./calcul";
import { type Generateur, int, melange, pick, type Tirage } from "./tirage";

const COURS = "conjugaison/participe-passe";
const verbe = (infinitif: string) => VERBS.find((v) => v.infinitive === infinitif)!;
const presents = { "être": verbe("être").forms["Présent"], avoir: verbe("avoir").forms["Présent"] };
type Aux = keyof typeof presents;

export type Genre = "ms" | "fs" | "mp" | "fp";
const NOMS_GENRES: Record<Genre, string> = { ms: "masculin singulier", fs: "féminin singulier", mp: "masculin pluriel", fp: "féminin pluriel" };
export const accorder = (participe: string, g: Genre) => {
  const base = g[0] === "f" ? `${participe}e` : participe;
  return g[1] === "p" && !base.endsWith("s") ? `${base}s` : base;
};

/** `avant` : le début de la phrase, sujet compris. Les paroles rapportées disent qui est « je », « nous »… */
type Sujet = { avant: string; apres: string; personne: number; genre: Genre; nom: string };
const s = (avant: string, personne: number, genre: Genre, nom = avant, apres = ""): Sujet => ({ avant, apres, personne, genre, nom });
const TIERS = [
  s("Tom", 2, "ms"), s("Inès", 2, "fs"), s("Les garçons", 5, "mp"), s("Les filles", 5, "fp"), s("Tom et Inès", 5, "mp"),
];
const AUTRES = [
  s("Tom, tu", 1, "ms", "tu (Tom)"), s("Inès, tu", 1, "fs", "tu (Inès)"),
  s("Les garçons disent : « Nous", 3, "mp", "nous (les garçons)", " »"), s("Les filles disent : « Nous", 3, "fp", "nous (les filles)", " »"),
  s("Les garçons, vous", 4, "mp", "vous (les garçons)"), s("Les filles, vous", 4, "fp", "vous (les filles)"),
];
const JE = [s("Tom dit : « Je", 0, "ms", "je (Tom)", " »"), s("Inès dit : « Je", 0, "fs", "je (Inès)", " »")];
const SUJETS = [...TIERS, ...AUTRES, ...JE];

/** Toujours avec être ; la suite de la phrase ne permet aucun complément d'objet. */
const AVEC_ETRE: [string, string, string[]][] = [
  ["aller", "allé", ["au marché", "à la rivière", "au refuge"]],
  ["venir", "venu", ["à la fête", "au village", "avec un ami"]],
  ["partir", "parti", ["tôt ce matin", "à la montagne", "sans bruit"]],
  ["arriver", "arrivé", ["en retard", "au port", "avant la nuit"]],
  ["tomber", "tombé", ["dans la neige", "près du pont", "dans l'herbe"]],
  ["rester", "resté", ["au chaud", "à la maison", "toute la soirée"]],
];
/** Toujours avec avoir, suivi d'un complément d'objet : aucune confusion possible. */
const AVEC_AVOIR: [string, string[]][] = [
  ["manger", ["une pomme", "des crêpes", "la soupe"]], ["chanter", ["une chanson", "des refrains"]],
  ["finir", ["le puzzle", "la maquette"]], ["choisir", ["une luge", "des livres"]],
  ["prendre", ["la barque", "des gants"]], ["voir", ["un renard", "des étoiles"]],
  ["faire", ["un gâteau", "une cabane"]], ["mettre", ["un bonnet", "des bottes"]],
];
const participeDe = (infinitif: string) => verbe(infinitif).forms["Passé composé"][0].split(" ")[1];

/** La phrase avec un trou. « Je » s'élide quand l'auxiliaire écrit est « ai ». */
const phrase = (x: Sujet, suite: string, aux?: string) =>
  `${aux === "ai" ? x.avant.replace(/Je$/, "J'") : `${x.avant} `}${aux ? `${aux} ` : ""}… ${suite}.${x.apres}`;

const norm = (t: string) => t.normalize("NFC").replace(/’/g, "'").replace(/\s+/g, " ").trim().toLowerCase();
/** Le participe seul, ou précédé du bon auxiliaire. */
const verifier = (reponse: string, aux: string) => (t: string) => norm(t) === reponse || norm(t) === `${aux} ${reponse}` || (aux === "ai" && norm(t) === `j'ai ${reponse}`);

/** Les quatre accords, complétés au besoin par les fautes habituelles (infinitif, terminaison en -t). */
function formes(r: Rng, participe: string, infinitif: string): string[] {
  const accords = [...new Set((["ms", "fs", "mp", "fp"] as const).map((g) => accorder(participe, g)))];
  if (accords.length === 4) return accords;
  const faute = melange(r, [infinitif, participe.replace(/s$/, "t")]).find((x) => !accords.includes(x))!;
  return [...accords, faute];
}

// ---------- ★ ----------

function auxiliaire(r: Rng): Tirage {
  const aux: Aux = r() < 0.5 ? "être" : "avoir";
  // « je » est écarté : « j'ai » se devinerait à l'élision
  const x = pick(r, [...TIERS, ...AUTRES]);
  const [infinitif, participe, complement] = aux === "être"
    ? (() => { const [i, p, c] = pick(r, AVEC_ETRE); return [i, accorder(p, x.genre), pick(r, c)]; })()
    : (() => { const [i, c] = pick(r, AVEC_AVOIR); return [i, participeDe(i), pick(r, c)]; })();
  const bonne = presents[aux][x.personne], autre = presents[aux === "être" ? "avoir" : "être"][x.personne];
  const voisine = pick(r, [0, 1, 2, 3, 4, 5].filter((p) => p !== x.personne && p !== 0));
  return {
    consigne: "Choisis l'auxiliaire qui complète la phrase.",
    enonce: phrase(x, `${participe} ${complement}`),
    reponse: bonne, choix: [bonne, autre, presents["être"][voisine], presents.avoir[voisine]], clavier: "texte", cours: COURS,
    explication: `« ${infinitif} » se conjugue ici avec l'auxiliaire ${aux} : ${x.nom} → ${bonne} ${participe}.`,
  };
}

// ---------- ★★ ----------

function avecEtre(r: Rng): Tirage {
  const x = pick(r, SUJETS), [infinitif, base, complements] = pick(r, AVEC_ETRE);
  const aux = presents["être"][x.personne], reponse = accorder(base, x.genre);
  return {
    consigne: `Complète avec le participe passé de « ${infinitif} », bien accordé.`,
    enonce: phrase(x, pick(r, complements), aux),
    reponse, choix: formes(r, base, infinitif), clavier: "texte", check: verifier(reponse, aux), cours: COURS,
    explication: `Avec être, le participe passé s'accorde avec le sujet : ${x.nom}, ${NOMS_GENRES[x.genre]} → ${reponse}.`,
  };
}

// ---------- ★★★ ----------

function codApres(r: Rng): Tirage {
  const x = pick(r, SUJETS), [infinitif, complements] = pick(r, AVEC_AVOIR), cod = pick(r, complements);
  const aux = presents.avoir[x.personne], reponse = participeDe(infinitif);
  return {
    consigne: `Complète avec le participe passé de « ${infinitif} ».`,
    enonce: phrase(x, cod, aux),
    reponse, choix: formes(r, reponse, infinitif), clavier: "texte", check: verifier(reponse, aux), cours: COURS,
    explication: `Avec avoir, le participe ne s'accorde pas avec le sujet. Le COD « ${cod} » est placé après : on écrit ${reponse}.`,
  };
}

type Cod = { groupe: string; genre: Genre; suite: string };
const c = (groupe: string, genre: Genre, suite: string): Cod => ({ groupe, genre, suite });
/** Des compléments dont le genre est évident, devant des verbes qui ne sont pas suivis d'un infinitif. */
const COD: [string, Cod[]][] = [
  ["manger", [c("La pomme", "fs", "était sucrée"), c("Les pommes", "fp", "venaient du village"), c("Le gâteau", "ms", "était bon"), c("Les biscuits", "mp", "sentaient le miel")]],
  ["choisir", [c("La luge", "fs", "glisse bien"), c("Les fleurs", "fp", "sentent bon"), c("Le livre", "ms", "raconte un voyage"), c("Les bonnets", "mp", "tiennent chaud")]],
  ["prendre", [c("La barque", "fs", "prend l'eau"), c("Les photos", "fp", "plaisent à Mamie Rose"), c("Le chemin", "ms", "mène au port"), c("Les skis", "mp", "sont neufs")]],
  ["voir", [c("La grenouille", "fs", "saute très loin"), c("Les étoiles", "fp", "brillaient fort"), c("Le renard", "ms", "a filé"), c("Les aigles", "mp", "volaient haut")]],
  ["chanter", [c("La chanson", "fs", "parle de la mer"), c("Les berceuses", "fp", "étaient douces"), c("Le refrain", "ms", "reste en tête"), c("Les airs", "mp", "viennent des montagnes")]],
  ["finir", [c("La maquette", "fs", "trône au refuge"), c("Les maquettes", "fp", "décorent la salle"), c("Le dessin", "ms", "plaît à Papi Léon"), c("Les puzzles", "mp", "occupent toute la table")]],
  ["faire", [c("La tarte", "fs", "sort du four"), c("Les cabanes", "fp", "tiennent bien"), c("Le pain", "ms", "sent bon"), c("Les nichoirs", "mp", "attendent les oiseaux")]],
  ["mettre", [c("La veste", "fs", "tient chaud"), c("Les bottes", "fp", "sont neuves"), c("Le bonnet", "ms", "gratte un peu"), c("Les gants", "mp", "sont trop grands")]],
];

function codAvant(r: Rng): Tirage {
  const [infinitif, cods] = pick(r, COD), cod = pick(r, cods);
  const personne = int(r, 0, 5);
  const sujet = personne === 2 ? pick(r, ["Tom", "Inès"]) : personne === 5 ? pick(r, ["les garçons", "les filles"]) : ["j'", "tu", "", "nous", "vous"][personne];
  const aux = presents.avoir[personne], base = participeDe(infinitif), reponse = accorder(base, cod.genre);
  const que = /^(Inès)/.test(sujet) ? "qu'" : "que ";
  return {
    consigne: `Complète avec le participe passé de « ${infinitif} ».`,
    enonce: `${cod.groupe} ${que}${sujet}${sujet === "j'" ? "" : " "}${aux} … ${cod.suite}.`,
    reponse, choix: formes(r, base, infinitif), clavier: "texte", check: verifier(reponse, aux), cours: COURS,
    explication: `Le COD « ${cod.groupe.toLowerCase()} », repris par « que », est placé avant « avoir » : le participe s'accorde avec lui (${NOMS_GENRES[cod.genre]}) → ${reponse}.`,
  };
}

export const participe: Generateur = (d, r) => (d === 1 ? auxiliaire(r) : d === 2 ? avecEtre(r) : pick(r, [avecEtre, codApres, codAvant])(r));
