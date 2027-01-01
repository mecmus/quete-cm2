/** Mes badges et mes outils : ce qui est gagné, et ce qui reste à gagner. */
import type { GameState } from "../../shared/contract";
import { PROFESSEURS, type Professeur } from "../../shared/professeurs";
import { bouton, fenetre, h } from "../dom";
import { SALLES } from "../monde/interieurs";
import { imageBadge, imageOutil } from "./icones";
import { OU, OUTILS } from "./logique";

function carte(p: Professeur, etat: GameState) {
  const gagne = etat.badges.includes(p.domaine), coupe = !etat.domaines.includes(p.domaine);
  const outil = p.outilNom[0].toUpperCase() + p.outilNom.slice(1);
  return h("li", { class: gagne ? "gagne" : coupe ? "coupe" : "a-gagner", "data-domaine": p.domaine },
    h("div", { class: "entete" }, imageBadge(p.domaine), h("div", {},
      h("h3", {}, p.titre),
      h("p", { class: "etat" }, gagne ? "✓ Badge gagné" : coupe ? "Pas à ton programme pour l'instant" : "Badge à gagner"))),
    h("p", {}, `${p.nom}, ${OU[p.zone]} (${SALLES[p.domaine].nom}).`),
    h("div", { class: "outil-gagne" }, imageOutil(p.outil), h("p", {}, h("strong", {}, outil), h("br"), OUTILS[p.outil].effet)));
}

export function ouvrirBadges(etat: GameState): void {
  const f = fenetre("panneau badges", "Badges et outils");
  const fermer = bouton("Fermer", f.fermer, { class: "fermer" });
  f.corps.append(
    h("header", { class: "tete" }, h("h2", {}, "Badges et outils"), h("span", { class: "solde" }, `${etat.badges.length} sur ${PROFESSEURS.length}`), fermer),
    h("p", {}, "Réussis l'examen d'un professeur avec une erreur au plus : tu gagnes son badge et son outil."),
    h("ul", { class: "liste-badges" }, ...PROFESSEURS.map((p) => carte(p, etat))));
  fermer.focus();
}
