/** La leçon d'un professeur : une fiche par page. */
import type { Domaine, FicheLecon } from "../../shared/contract";
import { api } from "../api";
import { bouton, fenetre, h } from "../dom";
import { signaler } from "../epreuves/epreuve";
import { persister } from "../reseau";
import { son } from "../son";
import { prof } from "./logique";

const liste = (classe: string, titre: string, lignes: string[]) =>
  lignes.length ? h("section", { class: classe }, h("h4", {}, titre), h("ul", {}, ...lignes.map((l) => h("li", {}, l)))) : "";

const page = (f: FicheLecon) => h("article", { class: "fiche-lecon" },
  h("h3", {}, f.titre),
  h("p", { class: "regle" }, f.regle),
  liste("points-cles", "À retenir", f.points),
  liste("exemples", "Exemples", f.exemples),
  liste("pieges", "⚠ Attention aux pièges", f.pieges),
  f.astuce ? h("p", { class: "astuce" }, h("strong", {}, "💡 Astuce : "), f.astuce) : "");

/** `examen` est absent quand le domaine n'est pas au programme. */
export async function ouvrirLecon(enfantId: string, domaine: Domaine, examen?: () => void): Promise<void> {
  const p = prof(domaine);
  let fiches: FicheLecon[] | undefined;
  try {
    fiches = await persister(() => api.lecon(enfantId, domaine), "Impossible d'ouvrir la leçon.");
  } catch (e) {
    return signaler(e);
  }
  if (!fiches?.length) return;
  const toutes = fiches;
  const f = fenetre("panneau lecon", `Leçon : ${p.titre}`);
  let i = 0;
  const afficher = () => {
    const dernier = i === toutes.length - 1;
    const aller = (pas: number) => () => {
      i += pas;
      son("Menu1");
      afficher();
    };
    const suite = !dernier ? bouton("Fiche suivante", aller(1), { class: "principal suivante" })
      : examen ? bouton("Passer l'examen", () => {
        f.fermer();
        examen();
      }, { class: "principal passer-examen" })
        : bouton("J'ai fini", f.fermer, { class: "principal fini" });
    f.corps.replaceChildren(
      h("header", { class: "tete" }, h("h2", {}, `Leçon : ${p.titre}`), h("span", { class: "avance" }, `Fiche ${i + 1} sur ${toutes.length}`), bouton("Fermer", f.fermer, { class: "fermer" })),
      page(toutes[i]),
      dernier && !examen ? h("p", { class: "info" }, "L'examen n'est pas à ton programme en ce moment.") : "",
      h("div", { class: "pied" }, i ? bouton("Fiche précédente", aller(-1), { class: "precedente" }) : h("span"), suite));
    f.el.scrollTop = 0;
    // Au clavier, Entrée suffit pour tourner les pages.
    suite.focus({ preventScroll: true });
  };
  afficher();
}
