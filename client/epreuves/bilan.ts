/** La fin d'une épreuve : points, récompenses, et ce qu'on peut tenter ensuite. */
import { TENUES_EXCLUSIVES } from "../../shared/boutique";
import type { AnswerResult, Difficulte, Domaine, Quest } from "../../shared/contract";
import { portrait } from "../ecrans/dialogue";
import { imageBadge, imageOutil } from "../ecrans/icones";
import { etoiles, issueExamen, niveauAuDessus, NOMS_NIVEAUX, OUTILS, prof } from "../ecrans/logique";
import { bouton, type Fenetre, h, perso, visage } from "../dom";
import { son } from "../son";

type Fin = NonNullable<AnswerResult["fin"]>;
/** Ce que l'enfant veut faire ensuite ; rien : retourner dans le monde. */
export type Suite = { rejouer: Difficulte | undefined } | { lecon: Domaine } | undefined;
export type Joue = { skin: string; quete?: Quest; examen?: Domaine; avaitLeBadge?: boolean };

const ligne = (titre: string, classe: string, valeur: string) => h("div", {}, h("dt", {}, titre), h("dd", { class: classe }, valeur));

const resume = (fin: Fin) => h("dl", { class: "gains" },
  ligne("Niveau", "niveau-joue", etoiles(fin.niveau)),
  ligne("Points gagnés", "points", `+${fin.points}`),
  fin.bonus > 0 && ligne("Bonus", "bonus", `+${fin.bonus}`));

const plafond = (fin: Fin) => fin.plafondAtteint && h("p", { class: "douce" }, "Tu as atteint le maximum de points d'entraînement pour aujourd'hui. Les nouvelles quêtes rapportent toujours.");

/** Le niveau qu'on vient de réussir est-il maîtrisé ? Et toute la quête ? */
function maitrise(q: Quest, fin: Fin) {
  const gains = fin.etat.quetes.find((x) => x.id === q.id)?.gains ?? [];
  if (!gains.find((g) => g.niveau === fin.niveau)?.maitrise) return false;
  const tout = gains.every((g) => g.maitrise);
  return h("p", { class: "medaille maitrise" }, `✓ Niveau ${etoiles(fin.niveau)} ${NOMS_NIVEAUX[fin.niveau]} maîtrisé, bravo !${tout ? " D'autres quêtes t'attendent." : ""}`);
}

const confettis = () => h("div", { class: "confettis", "aria-hidden": "true" }, ...Array.from({ length: 18 }, (_, i) => {
  const c = h("span");
  c.style.left = `${(i * 53) % 100}%`;
  c.style.animationDelay = `${(i % 6) * 0.18}s`;
  return c;
}));

/** La fête du badge, ou l'encouragement. */
function examen(d: Domaine, fin: Fin, j: Joue): { titre: string; corps: (Node | string | false)[]; revoir: boolean } {
  const p = prof(d), issue = issueExamen(fin, !!j.avaitLeBadge);
  const parle = (texte: string) => h("div", { class: "parole" }, visage("heros", p.sprite), h("div", {}, h("strong", {}, p.nom), h("p", {}, texte)));
  if (issue === "badge") {
    const outil = fin.outil ?? p.outil;
    return {
      titre: "Badge gagné !", revoir: false,
      corps: [
        confettis(),
        h("div", { class: "fete" }, h("div", { class: "lot badge-gagne" }, imageBadge(d), h("strong", {}, `Badge ${p.titre}`)),
          h("div", { class: "lot outil-nouveau" }, imageOutil(outil), h("strong", {}, p.outilNom[0].toUpperCase() + p.outilNom.slice(1)))),
        h("p", { class: "usage" }, OUTILS[outil].effet, " ", OUTILS[outil].ou),
        parle("Magnifique ! Tu l'as bien mérité."),
      ],
    };
  }
  if (issue === "deja") return { titre: "Examen réussi !", revoir: false, corps: [parle("Toujours aussi solide. Ton badge brille encore.")] };
  return {
    titre: issue === "sans_badge" ? "Presque le badge !" : "Continue, tu progresses", revoir: true,
    corps: [
      parle(issue === "sans_badge" ? "Tu es arrivé au bout, bravo ! Pour le badge, il faut une erreur au plus. Revoyons la leçon ensemble." : "Cet examen est costaud. Écoute encore ma leçon, puis réessaie : tu vas y arriver."),
    ],
  };
}

export function bilan(f: Fenetre, j: Joue, fin: Fin): Promise<Suite> {
  son(fin.badge || fin.tenue ? "Gold1" : fin.reussie ? (fin.cristal ? "Gold1" : "Success2") : "GameOver");
  const q = j.quete, ex = j.examen ? examen(j.examen, fin, j) : undefined;
  const tenue = fin.tenue ? TENUES_EXCLUSIVES.find((a) => a.sprite === fin.tenue) : undefined;
  const mieux = q && fin.reussie ? niveauAuDessus(q, fin.etat.quetes.find((x) => x.id === q.id), fin.niveau) : undefined;
  return new Promise((resoudre) => {
    const retour = bouton("Retourner dans le monde", () => resoudre(undefined), { class: `retour${ex?.revoir ? "" : " principal"}` });
    const revoir = ex?.revoir && bouton("Revoir la leçon", () => resoudre({ lecon: j.examen! }), { class: "principal revoir-lecon" });
    const encore = !fin.reussie && !j.examen && bouton("Recommencer", () => resoudre({ rejouer: fin.niveau }), { class: "recommencer" });
    const titre = ex?.titre ?? (fin.reussie ? "Épreuve réussie !" : "Plus de cœurs pour cette fois");
    f.corps.replaceChildren(h("section", { class: `bilan${fin.badge ? " en-fete" : ""}`, "aria-live": "polite" },
      h("h2", {}, titre),
      ...(ex?.corps ?? [
        q ? h("div", { class: "parole" }, portrait(q.pnj),
          h("div", {}, h("strong", {}, q.pnjNom), ...(fin.reussie ? q.dialogue.succes : q.dialogue.echec).map((l) => h("p", {}, l))))
          : h("p", {}, fin.reussie ? "Bel entraînement !" : "Tu peux recommencer quand tu veux."),
        fin.reussie && !tenue && perso(j.skin, 4),
      ]),
      tenue && h("div", { class: "lot tenue-gagnee" }, perso(tenue.sprite!, 5), h("strong", {}, `Tenue exclusive : ${tenue.nom}`), h("p", {}, "Porte-la depuis la boutique, au rayon Tenues.")),
      resume(fin),
      fin.sansFaute && fin.reussie && h("p", { class: "medaille" }, "★ Sans aucune faute !"),
      !!q && fin.reussie && maitrise(q, fin),
      fin.cristal && h("p", { class: "cristal-gagne" }, h("span", { class: `cristal ${fin.cristal}`, "aria-hidden": "true" }), "Tu as gagné un cristal !"),
      plafond(fin),
      h("p", {}, `Tu as maintenant ${fin.etat.points} points.`),
      mieux && h("div", { class: "defi" },
        h("p", {}, "Et si tu montais d'un cran ? ", h("strong", {}, `${etoiles(mieux.niveau)} ${NOMS_NIVEAUX[mieux.niveau]}`), " : jusqu'à ", h("strong", {}, `${mieux.max} points`), "."),
        bouton(`Essayer ${etoiles(mieux.niveau)}`, () => resoudre({ rejouer: mieux.niveau }), { class: "essayer" })),
      h("div", { class: "rangee" }, revoir, retour, encore)));
    f.el.scrollTop = 0;
    (revoir || retour).focus({ preventScroll: true });
  });
}
