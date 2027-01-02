/** Les sujets de chaque domaine. Livrable au client : aucun import à l'exécution. */
import type { Sujet } from "./moteur";
import type { Domaine } from "./professeurs";

export const SUJETS_DOMAINE: Record<Domaine, Sujet[]> = {
  conjugaison: ["conjugaison", "plus-que-parfait", "participe"],
  grammaire: ["natures", "fonctions"],
  orthographe: ["homophones", "fautes"],
  calcul: ["mental", "operations", "decimaux", "grands-nombres", "multiples", "decimaux-calcul"],
  fractions: ["fractions-lire", "fractions-droite", "fractions-entier", "fractions-comparer", "fractions-calculer", "fractions-quantite"],
  geometrie: ["geometrie", "problemes", "donnees"],
  histoire: ["histoire-t1", "histoire-t2", "histoire-t3", "histoire-t4", "histoire-t5", "histoire-t6"],
  anglais: ["be", "have", "can"],
};
