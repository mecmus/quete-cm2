/** Le point d'entrée unique quand l'enfant parle à un professeur. La leçon et l'examen se brancheront ici. */
import type { Domaine } from "../../shared/professeurs";
import { PROFESSEURS } from "../../shared/professeurs";
import { visage } from "../dom";
import { replique } from "./dialogue";

export function parlerProfesseur(domaine: Domaine): void {
  const p = PROFESSEURS.find((x) => x.domaine === domaine)!;
  replique({ nom: p.nom, portrait: visage("heros", p.sprite), sousTitre: p.titre, lignes: p.accueil, fin: "À bientôt !" });
}
