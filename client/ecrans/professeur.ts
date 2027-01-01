/** Chez un professeur : l'accueil, la leçon, l'examen. */
import type { Domaine, GameState } from "../../shared/contract";
import { coeurs } from "../../shared/points";
import { bouton, fenetre, h, visage } from "../dom";
import { replique } from "./dialogue";
import { imageBadge, imageOutil } from "./icones";
import { ouvrirLecon } from "./lecon";
import { prof } from "./logique";

export type Chez = {
  enfantId: string;
  etat(): GameState;
  /** Lance l'examen du domaine. */
  examen(d: Domaine): void;
};

/** Ce qu'il faut savoir avant de commencer. */
function annoncer(d: Domaine, c: Chez) {
  const p = prof(d), etat = c.etat();
  const f = fenetre("boite annonce-examen", `Examen : ${p.titre}`);
  const commencer = bouton("Je commence", () => {
    f.fermer();
    c.examen(d);
  }, { class: "principal commencer" });
  f.corps.append(
    h("h2", {}, `Examen : ${p.titre}`),
    h("p", {}, `8 questions : d'abord les bases (★), puis le niveau moyen (★★). Tu as ${coeurs(false, etat.outils.includes("amulette"))} cœurs.`),
    etat.badges.includes(d) ? h("p", { class: "enjeu" }, "✓ Examen maîtrisé : ce badge est à toi, bravo ! Le repasser rapporte un petit gain.")
      : h("p", { class: "enjeu" }, h("strong", {}, "Une erreur au plus"), ` pour gagner le badge et ${p.outilNom}.`),
    h("p", { class: "lots" }, imageBadge(d), imageOutil(p.outil)),
    h("div", { class: "rangee" }, commencer, bouton("Pas maintenant", f.fermer, { class: "plus-tard" })));
  commencer.focus();
}

export function voirLecon(d: Domaine, c: Chez): void {
  void ouvrirLecon(c.enfantId, d, c.etat().domaines.includes(d) ? () => annoncer(d, c) : undefined);
}

export function parlerProfesseur(domaine: Domaine, c: Chez): void {
  const p = prof(domaine);
  const coupe = !c.etat().domaines.includes(domaine);
  replique({
    nom: p.nom, portrait: visage("heros", p.sprite), sousTitre: p.titre, lignes: p.accueil,
    final: (fermer) => {
      const puis = (suite: () => void) => () => {
        fermer();
        suite();
      };
      return [
        ...(coupe ? [h("p", { class: "info hors" }, "L'examen n'est pas à ton programme en ce moment. La leçon reste ouverte.")] : []),
        bouton("Écouter la leçon", puis(() => voirLecon(domaine, c)), { class: "principal ecouter" }),
        coupe ? h("button", { type: "button", disabled: true, class: "examen" }, "Examen hors programme")
          : bouton("Passer l'examen", puis(() => annoncer(domaine, c)), { class: "examen" }),
        bouton("À bientôt", fermer, { class: "plus-tard" }),
      ];
    },
  });
}
