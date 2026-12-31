/** Ce que disent les personnages, avant de lancer (ou non) l'épreuve. */
import type { Mode, Quest, QuestStatus } from "../../shared/contract";
import { QUETES } from "../../shared/quetes";
import { bouton, fenetre, h, visage } from "../dom";
import { BOSS } from "../monde/boss";
import { son } from "../son";

const EPREUVES: Record<Mode, string> = { dalles: "Les dalles", duel: "Un duel", coffre: "Le cadenas", grenouille: "La grenouille", mots: "Les mots gravés", gue: "Le gué" };

export function parler(q: Quest, statut: QuestStatus, reussies: Set<string>, commencer: () => void): void {
  const manquantes = q.prerequis.filter((p) => !reussies.has(p)).map((p) => QUETES.find((x) => x.id === p)!);
  const lignes = statut === "verrouillee"
    ? ["Pas encore ! J'ai besoin que tu sois plus fort.", `Réussis d'abord : ${manquantes.map((m) => `« ${m.titre} »`).join(", ")}.`]
    : statut === "reussie" ? [...q.dialogue.succes, "Tu veux rejouer pour t'entraîner ? Tu gagneras moins de points."] : q.dialogue.intro;
  let i = 0;
  const f = fenetre("dialogue", q.pnjNom);
  const texte = h("p", { class: "replique", "aria-live": "polite" });
  const actions = h("div", { class: "rangee" });
  f.corps.append(h("div", { class: "parole" }, visage(q.pnj in BOSS ? "boss" : "heros", q.pnj), h("div", {}, h("strong", {}, q.pnjNom), h("span", { class: "sous-titre" }, `${q.titre} · ${EPREUVES[q.mode]} · ${q.nbQuestions} questions`), texte)), actions);

  const afficher = () => {
    texte.textContent = lignes[i];
    const fin = i === lignes.length - 1;
    const principal = !fin
      ? bouton("Suivant", () => {
        i++;
        son("Menu1");
        afficher();
      }, { class: "principal suivant" })
      : statut === "verrouillee" ? bouton("D'accord", f.fermer, { class: "principal" })
        : bouton(statut === "reussie" ? "Rejouer" : "Commencer", () => {
          f.fermer();
          commencer();
        }, { class: "principal commencer" });
    actions.replaceChildren(principal, ...(fin && statut === "verrouillee" ? [] : [bouton("Plus tard", f.fermer, { class: "plus-tard" })]));
    principal.focus();
  };
  son("Accept");
  afficher();
}
