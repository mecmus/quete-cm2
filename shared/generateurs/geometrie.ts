/**
 * Géométrie et mesures (CM2). Le contrat ne transporte pas de figure (voir `Visuel`) :
 * chaque question se comprend avec le texte seul.
 */
import { fr, norm, type Niveau, type Rng } from "./calcul";

export type Theme = "figures" | "angles" | "symetrie" | "conversions" | "perimetre-aire";
export const THEMES: { id: Theme; label: string }[] = [
  { id: "figures", label: "Figures" }, { id: "angles", label: "Angles" }, { id: "symetrie", label: "Symétrie" },
  { id: "conversions", label: "Conversions" }, { id: "perimetre-aire", label: "Périmètres et aires" },
];
export type GQ = { theme: Theme; consigne: string; enonce?: string; choix?: string[]; reponse: string; unite?: string; aide: string; cours: string; pieges?: string[] };

const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T,>(r: Rng, xs: T[]) => xs[Math.floor(r() * xs.length)];
const shuffle = <T,>(r: Rng, xs: T[]) => xs.map((x) => [r(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

/** Descriptions sans ambiguïté : une seule figure convient. */
export const FIGURES: Record<string, { description: string; aide: string }> = {
  "carré": { description: "J'ai 4 côtés égaux et 4 angles droits.", aide: "Carré : 4 côtés égaux et 4 angles droits." },
  "rectangle": { description: "J'ai 4 angles droits. Mes côtés n'ont pas tous la même longueur.", aide: "Rectangle : 4 angles droits, côtés opposés égaux deux à deux." },
  "losange": { description: "J'ai 4 côtés égaux, mais aucun angle droit.", aide: "Losange : 4 côtés égaux." },
  "triangle rectangle": { description: "J'ai 3 côtés et un angle droit.", aide: "Un triangle rectangle a un angle droit." },
  "triangle équilatéral": { description: "J'ai 3 côtés, tous de la même longueur.", aide: "Un triangle équilatéral a 3 côtés égaux." },
  "triangle isocèle": { description: "J'ai 3 côtés. Deux sont égaux, le troisième est différent. Je n'ai pas d'angle droit.", aide: "Un triangle isocèle a 2 côtés égaux." },
  "cercle": { description: "Tous mes points sont à la même distance de mon centre.", aide: "Le cercle : cette distance s'appelle le rayon." },
  "pentagone": { description: "Je suis un polygone à 5 côtés.", aide: "Penta veut dire cinq." },
  "hexagone": { description: "Je suis un polygone à 6 côtés.", aide: "Hexa veut dire six." },
};
/** Axes de symétrie des figures usuelles (cas général pour chacune). */
export const AXES: [string, number][] = [
  ["un carré", 4], ["un rectangle qui n'est pas un carré", 2], ["un losange qui n'est pas un carré", 2], ["un triangle équilatéral", 3],
  ["un triangle isocèle qui n'est pas équilatéral", 1], ["la lettre majuscule A", 1], ["la lettre majuscule H", 2],
];
const UNITES = { longueur: ["km", "hm", "dam", "m", "dm", "cm", "mm"], masse: ["kg", "hg", "dag", "g"], contenance: ["hL", "daL", "L", "dL", "cL", "mL"] };
const nombre = (x: number) => fr(x, Number.isInteger(x) ? 0 : 3).replace(/(,\d*?)0+$/, "$1").replace(/,$/, "");
const nombres = (...xs: number[]) => xs.filter((x) => x > 0).map((x) => nombre(Math.round(x * 1000) / 1000));

function conversion(r: Rng, ecart: number, maxi: number, virgule = false): GQ {
  const [g, us] = pick(r, Object.entries(UNITES));
  let a = 0, b = 0;
  while (Math.abs(a - b) !== ecart) { a = int(r, 0, us.length - 1); b = int(r, 0, us.length - 1); }
  // à virgule : seulement vers une unité plus petite, le résultat reste simple à écrire
  const v = b <= a ? int(r, 1, maxi * 10) : virgule ? int(r, 101, maxi) / 100 : int(r, 1, maxi);
  const res = Math.round(v * 10 ** (b - a) * 1000) / 1000;
  return { theme: "conversions", consigne: `Convertis : ${nombre(v)} ${us[a]} = ? ${us[b]}`, reponse: nombre(res), unite: us[b],
    aide: `Tableau des unités de ${g} : ${us.join(" | ")}. Chaque colonne vaut 10 fois la suivante.`, cours: "mesures/conversions", pieges: nombres(res * 10, res / 10, res * 100, v) };
}

const figure = (r: Rng, noms: string[]): GQ => {
  const n = pick(r, noms), autres = shuffle(r, Object.keys(FIGURES).filter((x) => x !== n)).slice(0, 3);
  return { theme: "figures", consigne: "Qui suis-je ?", enonce: FIGURES[n].description, choix: shuffle(r, [n, ...autres]), reponse: n, aide: FIGURES[n].aide, cours: "geometrie/figures" };
};

const GEN: Record<Theme, (r: Rng, niveau: Niveau) => GQ> = {
  figures: (r, niveau) => figure(r, niveau === 1 ? ["carré", "rectangle", "cercle", "triangle rectangle", "pentagone", "hexagone"] : ["losange", "triangle équilatéral", "triangle isocèle"]),
  angles: (r, niveau) => {
    const t = pick(r, ["aigu", "droit", "obtus"]);
    const aide = "Compare avec le coin d'une équerre (90°) : plus petit = aigu, égal = droit, plus grand = obtus.";
    const base = { theme: "angles" as const, choix: ["aigu", "droit", "obtus"], reponse: t, aide, cours: "geometrie/angles" };
    if (niveau === 3) {
      // entre les deux aiguilles d'une horloge, à une heure pile
      const h = t === "droit" ? pick(r, [3, 9]) : t === "aigu" ? pick(r, [1, 2, 10, 11]) : pick(r, [4, 5, 7, 8]);
      return { ...base, consigne: "Regarde les aiguilles dans ta tête. Cet angle est-il aigu, droit ou obtus ?", enonce: `Il est ${h} h pile. Quel angle font les deux aiguilles (le plus petit des deux) ?` };
    }
    // niveau 1 : nettement plus petit ou plus grand qu'un angle droit ; niveau 2 : tout près de 90°
    const deg = t === "droit" ? 90 : niveau === 1 ? (t === "aigu" ? int(r, 3, 8) : int(r, 24, 34)) * 5 : t === "aigu" ? int(r, 75, 89) : int(r, 91, 105);
    return { ...base, consigne: "Cet angle est-il aigu, droit ou obtus ?", enonce: `Un angle mesure ${deg}°. L'angle droit mesure 90°.` };
  },
  symetrie: (r) => {
    const [f, n] = pick(r, AXES);
    return { theme: "symetrie", consigne: `Combien d'axes de symétrie a ${f} ?`, reponse: String(n), aide: "Un axe de symétrie partage la figure en deux moitiés qui se superposent quand on plie.", cours: "geometrie/symetrie", pieges: ["0", "1", "2", "3", "4"].filter((x) => x !== String(n)) };
  },
  conversions: (r, niveau) => (niveau === 3 ? conversion(r, 3, 999, true) : niveau === 2 ? conversion(r, 2, 99) : conversion(r, 1, 20)),
  "perimetre-aire": (r, niveau) => {
    const unit = pick(r, ["cm", "m"]);
    const base = { theme: "perimetre-aire" as const, cours: "mesures/perimetre-aire" };
    if (niveau === 1) {
      const c = int(r, 2, 25);
      return { ...base, consigne: "Calcule le périmètre.", enonce: `Un carré a des côtés de ${c} ${unit}.`, reponse: String(4 * c), unite: unit, aide: `Périmètre du carré = 4 × côté = 4 × ${c}`, pieges: nombres(c * c, 2 * c, 3 * c) };
    }
    if (niveau === 3) {
      const w = int(r, 6, 40), h = int(r, 3, 25);
      if (r() < 0.5) return { ...base, consigne: "Calcule l'aire du rectangle.", enonce: `Son périmètre est ${2 * (w + h)} ${unit} et sa longueur est ${w} ${unit}.`, reponse: fr(w * h), unite: `${unit}²`,
        aide: `Demi-périmètre = ${w + h}. Largeur = ${w + h} − ${w} = ${h}. Aire = ${w} × ${h}.`, pieges: nombres(2 * (w + h) * w, (w + h) * w, 2 * (w + h)) };
      const c = int(r, 2, Math.min(w, h));
      return { ...base, consigne: "Calcule l'aire qui reste.", enonce: `Dans un jardin rectangulaire de ${w} m sur ${h} m, on creuse une mare carrée de ${c} m de côté.`, reponse: fr(w * h - c * c), unite: "m²",
        aide: `Aire du jardin − aire de la mare = ${w} × ${h} − ${c} × ${c}.`, pieges: nombres(w * h, w * h - 4 * c, w * h + c * c) };
    }
    const w = int(r, 3, 15), h = int(r, 2, w - 1), aire = r() < 0.5;
    return { ...base, consigne: `Calcule ${aire ? "l'aire" : "le périmètre"} du rectangle.`, enonce: `Longueur : ${w} ${unit}. Largeur : ${h} ${unit}.`, reponse: String(aire ? w * h : 2 * (w + h)), unite: aire ? `${unit}²` : unit,
      aide: aire ? `Aire du rectangle = longueur × largeur = ${w} × ${h}` : `Périmètre = 2 × (longueur + largeur) = 2 × (${w} + ${h})`, pieges: nombres(aire ? 2 * (w + h) : w * h, w + h, aire ? w * h + w : 2 * w + h) };
  },
};

export function makeGQ(n: number, themes: Theme[], r: Rng = Math.random, niveau: Niveau = 2): GQ[] {
  return Array.from({ length: n }, () => GEN[pick(r, themes)](r, niveau));
}
export const checkGQ = (q: GQ, s: string) => (q.choix ? s === q.reponse : norm(s.replace(/[a-zA-Z²]+$/, "")) === norm(q.reponse));
