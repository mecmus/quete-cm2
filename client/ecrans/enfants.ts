/** Qui joue ? */
import type { Child, Session } from "../../shared/contract";
import { bouton, h, perso } from "../dom";

export function ecranEnfants(racine: HTMLElement, s: Session, actions: { jouer(e: Child): void; parent(): void; sortir(): void }) {
  racine.replaceChildren(h("div", { class: "page accueil" },
    h("header", { class: "titre" }, h("h1", {}, "Qui joue ?")),
    s.enfants.length
      ? h("ul", { class: "enfants" }, ...s.enfants.map((e) => h("li", {}, bouton("", () => actions.jouer(e), { class: "enfant" }))))
      : h("p", { class: "carton" }, "Aucun joueur pour l'instant. Demande à un parent d'ouvrir l'espace parent pour en ajouter un."),
    h("div", { class: "rangee" }, bouton("Espace parent", () => actions.parent()), bouton("Se déconnecter", () => actions.sortir())),
  ));
  racine.querySelectorAll("button.enfant").forEach((b, i) => b.append(perso(s.enfants[i].skin, 5), h("span", {}, s.enfants[i].pseudo)));
}
