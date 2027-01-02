/** La leçon de chaque professeur : des fiches reprises telles quelles de cours.json. */
import type { FicheLecon } from "../shared/contract";
import { getCours } from "../shared/generateurs/cours";
import type { Domaine } from "../shared/professeurs";

export const LECONS: Record<Domaine, string[]> = {
  conjugaison: ["conjugaison/present", "conjugaison/imparfait", "conjugaison/futur", "conjugaison/passe-compose", "conjugaison/passe-simple", "conjugaison/plus-que-parfait", "conjugaison/participe-passe"],
  grammaire: ["grammaire/natures", "grammaire/fonctions", "orthographe/accord"],
  orthographe: ["orthographe/homophones", "orthographe/accord", "orthographe/accents", "orthographe/mots"],
  calcul: ["calcul/mental", "calcul/operations", "calcul/decimaux", "calcul/grands-nombres", "calcul/multiples", "calcul/decimaux-operations"],
  fractions: ["fractions/lire", "fractions/droite", "fractions/entier", "fractions/comparer", "fractions/calculer", "fractions/quantite"],
  geometrie: ["geometrie/figures", "geometrie/angles", "geometrie/symetrie", "mesures/perimetre-aire", "mesures/conversions", "calcul/problemes", "geometrie/donnees"],
  histoire: ["histoire/republique-1792", "histoire/iiie-republique", "histoire/progres-techniques", "histoire/guerre-14-18-front", "histoire/resistance-liberation", "histoire/construction-europeenne"],
  anglais: ["anglais/be", "anglais/have", "anglais/can"],
};

export const lecon = (domaine: Domaine): FicheLecon[] =>
  LECONS[domaine].map((id) => {
    const { titre, regle, points, exemples, pieges, astuce } = getCours(id)!;
    return { titre, regle, points, exemples, pieges, ...(astuce && { astuce }) };
  });
