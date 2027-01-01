/** Le choix du niveau avant une quête : ce que chacun peut rapporter saute aux yeux. */
import type { Difficulte, Quest } from "../../shared/contract";
import { bouton, h } from "../dom";
import { choixNiveaux, type EtatQuete, etoiles, NOMS_NIVEAUX } from "./logique";

const MAITRISE = "✓ Maîtrisé";
const points = (n: number) => `${n} point${n > 1 ? "s" : ""}`;

export function choixDuNiveau(q: Quest, e: EtatQuete | undefined, choisir: (n: Difficulte) => void): HTMLElement {
  const choix = choixNiveaux(q, e);
  const meilleur = e?.niveau;
  const rappel = h("p", { class: "meilleur" }, meilleur ? `Ton meilleur niveau réussi : ${etoiles(meilleur)} ${NOMS_NIVEAUX[meilleur]}.` : "Tu ne l'as pas encore réussie.");
  if (choix.length === 1) {
    const [c] = choix;
    return h("div", { class: "niveaux seul" }, rappel,
      h("p", { class: "gain-seul" }, `${etoiles(c.niveau)} ${NOMS_NIVEAUX[c.niveau]} : jusqu'à `, h("strong", {}, points(c.max))),
      c.maitrise && h("p", { class: "maitrise" }, MAITRISE),
      bouton(meilleur ? "Rejouer" : "Commencer", () => choisir(c.niveau), { class: "principal commencer", "data-niveau": c.niveau }));
  }
  return h("div", { class: "niveaux", role: "group", "aria-label": "Choisis ton niveau" }, rappel,
    h("div", { class: "cartes" }, ...choix.map((c) => {
      const jauge = h("span", {});
      // Par le DOM et non par un attribut : la politique de sécurité reste respectée.
      jauge.style.width = `${Math.max(4, Math.round(c.part * 100))}%`;
      return bouton(h("span", { class: "contenu" },
        h("span", { class: "nom-niveau" }, h("span", { class: "etoiles" }, etoiles(c.niveau)), ` ${NOMS_NIVEAUX[c.niveau]}`),
        h("span", { class: "gain" }, "jusqu'à ", h("strong", {}, String(c.max)), c.max > 1 ? " points" : " point"),
        h("span", { class: "jauge-gain", "aria-hidden": "true" }, jauge),
        h("span", { class: `deja${c.maitrise ? " maitrise" : ""}` }, c.maitrise ? MAITRISE : c.reussi ? "✓ Déjà réussi : rapporte moins" : "")),
        () => choisir(c.niveau), { class: `commencer niveau n${c.niveau}`, "data-niveau": c.niveau });
    })));
}
