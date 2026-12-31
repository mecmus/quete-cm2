import data from "../content/cours.json" with { type: "json" };
import type { Fiche } from "../contract";
import type { Tense } from "./conjugaison";

export type Cours = { id: string; matiere: string; titre: string; regle: string; points: string[]; exemples: string[]; pieges: string[]; astuce: string; source: string; valide: boolean };
export const COURS = data as Cours[];
export const getCours = (id: string) => COURS.find((c) => c.id === id);
export const COURS_TEMPS: Record<Tense, string> = {
  "Présent": "conjugaison/present", "Imparfait": "conjugaison/imparfait", "Passé simple": "conjugaison/passe-simple",
  "Futur simple": "conjugaison/futur", "Passé composé": "conjugaison/passe-compose",
};
/** Version courte d'une fiche, affichée après une erreur. */
export function fiche(coursId: string): Fiche | undefined {
  const c = getCours(coursId);
  return c && { titre: c.titre, regle: c.regle, exemple: c.exemples[0], astuce: c.astuce };
}
