/** Le bandeau du jeu (points, cristaux, menu) et le texte qui dit quoi faire ici. */
import type { GameState } from "../../shared/contract";
import { bouton, h } from "../dom";
import type { Cible } from "../monde/scene";
import { basculerMuet, estMuet } from "../son";
import { cristaux, prof, resumeCristaux } from "./logique";

type Actions = { journal(): void; badges(): void; boutique(): void; sortir(): void };

export function bandeau(pseudo: string, a: Actions) {
  const points = h("span", { class: "points-total" });
  const gemmes = h("span", { class: "cristaux", role: "img" });
  const muet = bouton("", () => {
    basculerMuet();
    majSon();
  }, { class: "muet" });
  const majSon = () => {
    muet.replaceChildren(estMuet() ? "🔇" : "🔊", h("span", { class: "libelle" }, estMuet() ? " Son coupé" : " Son"));
    muet.setAttribute("aria-label", estMuet() ? "Son coupé" : "Son");
    muet.setAttribute("aria-pressed", String(estMuet()));
  };
  majSon();
  const el = h("header", { class: "hud" },
    h("div", { class: "infos" }, h("strong", { class: "pseudo" }, pseudo), points, gemmes),
    h("nav", { "aria-label": "Menu du jeu" },
      bouton("Quêtes", a.journal, { class: "ouvrir-journal" }),
      bouton("Badges", a.badges, { class: "ouvrir-badges" }),
      bouton("Boutique", a.boutique, { class: "ouvrir-boutique" }),
      muet,
      bouton("Sortir", a.sortir, { class: "sortir" })));
  return {
    el,
    maj(etat: GameState) {
      points.textContent = `★ ${etat.points} points`;
      const c = cristaux(etat);
      gemmes.replaceChildren(...c.map((x) => h("span", { class: `cristal ${x.zone}${x.etat === "gagne" ? "" : x.etat === "a_gagner" ? " absent" : " hors"}` })));
      gemmes.setAttribute("aria-label", resumeCristaux(c));
      gemmes.title = resumeCristaux(c);
    },
  };
}

export function texteInvite(c: NonNullable<Cible>, possede: boolean): string {
  const comment = matchMedia("(pointer: coarse)").matches ? "Touche « Agir »" : "Appuie sur Espace";
  switch (c.type) {
    case "boutique": return `${comment} pour entrer dans la boutique`;
    case "maison": return `Maison de ${prof(c.domaine).nom} · ${prof(c.domaine).titre}`;
    case "prof": return `${comment} pour parler à ${prof(c.domaine).nom}`;
    case "pnj": return `${comment} pour ${c.personnage.coffre ? "ouvrir le coffre" : `parler à ${c.personnage.nom}`}`;
    default:
      if (c.obstacle.id === "barque") return `${comment} pour ${possede ? "prendre la barque" : "regarder la barque"}`;
      return `${comment} pour ${possede ? "dégager le passage" : "regarder ce qui barre le passage"}`;
  }
}
