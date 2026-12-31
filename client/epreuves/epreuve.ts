/** Déroulement d'une épreuve : questions, correction, fiche après une erreur, récompense. */
import type { Answer, AnswerResult, Challenge, Fiche, GameState, Mode, Quest, Zone } from "../../shared/contract";
import { api, ErreurApi, SessionPerdue } from "../api";
import { bouton, confirmer, fenetre, type Fenetre, h, perso, visage } from "../dom";
import { BOSS } from "../monde/boss";
import { persister } from "../reseau";
import { musique, type Piste, son } from "../son";
import { dalles } from "./dalles";
import { coffre, duel, gravure, gue, scenGrenouille } from "./scenes";
import type { FabriqueMise, Mise } from "./types";
import { dessiner } from "./visuels";

const MISES: Record<Mode, FabriqueMise> = { dalles, duel, coffre, grenouille: scenGrenouille, mots: gravure, gue };
/** Le format décide de l'interaction : une mise en scène qui ne le connaît pas laisse la place au duel. */
const FORMAT_DU_MODE: Partial<Record<Mode, string>> = { dalles: "choix", coffre: "saisie", grenouille: "droite", mots: "mots", gue: "ordre" };

export type Demande = {
  enfantId: string;
  skin: string;
  zone: Zone;
  /** Absente pour un entraînement. */
  quete?: Quest;
  surEtat(e: GameState): void;
};

const coeursDe = (n: number, total: number) =>
  h("span", { class: "coeurs", role: "img", "aria-label": `${n} coeur${n > 1 ? "s" : ""} sur ${total}` },
    ...Array.from({ length: total }, (_, i) => h("span", { class: `coeur ${i < n ? "plein" : "vide"}` })));

function correction(r: AnswerResult, continuer: () => void) {
  const f: Fiche | undefined = r.correct ? undefined : r.fiche;
  const suite = bouton(r.fin ? "Voir le résultat" : r.correct ? "Continuer" : "J'ai lu, je continue", continuer, { class: "principal continuer" });
  const el = h("section", { class: `correction ${r.correct ? "juste" : "faux"}`, "aria-live": "polite" },
    h("h3", {}, r.correct ? "✓ Bravo, c'est juste !" : "✗ Pas encore. Regarde :"),
    !r.correct && h("p", { class: "solution" }, "La bonne réponse : ", h("strong", {}, r.solution)),
    h("p", { class: "explication" }, r.explication),
    f && h("div", { class: "fiche" },
      h("h4", {}, `La fiche : ${f.titre}`),
      h("p", {}, f.regle),
      f.exemple && h("p", {}, h("strong", {}, "Exemple : "), f.exemple),
      f.astuce && h("p", {}, h("strong", {}, "Astuce : "), f.astuce)),
    !r.correct && !r.fin && h("p", { class: "douce" }, "Cette question reviendra à la fin : tu pourras la réussir."),
    suite);
  return { el, suite };
}

/** Rend vrai si l'enfant veut recommencer. */
function bilan(f: Fenetre, d: Demande, c: Challenge, fin: NonNullable<AnswerResult["fin"]>): Promise<boolean> {
  son(fin.reussie ? (fin.cristal ? "Gold1" : "Success2") : "GameOver");
  const q = d.quete;
  return new Promise((resoudre) => {
    const retour = bouton("Retourner dans le monde", () => resoudre(false), { class: "principal retour" });
    const encore = !fin.reussie && bouton("Recommencer", () => resoudre(true), { class: "recommencer" });
    f.corps.replaceChildren(h("section", { class: "bilan", "aria-live": "polite" },
      h("h2", {}, fin.reussie ? "Épreuve réussie !" : "Plus de coeurs pour cette fois"),
      q ? h("div", { class: "parole" }, visage(q.pnj in BOSS ? "boss" : "heros", q.pnj),
        h("div", {}, h("strong", {}, q.pnjNom), ...(fin.reussie ? q.dialogue.succes : q.dialogue.echec).map((l) => h("p", {}, l))))
        : h("p", {}, fin.reussie ? "Bel entraînement !" : "Tu peux recommencer quand tu veux."),
      fin.reussie && perso(d.skin, 4),
      h("dl", { class: "gains" },
        h("div", {}, h("dt", {}, "Points gagnés"), h("dd", { class: "points" }, `+${fin.points}`)),
        fin.bonus > 0 && h("div", {}, h("dt", {}, "Bonus"), h("dd", { class: "bonus" }, `+${fin.bonus}`))),
      fin.sansFaute && fin.reussie && h("p", { class: "medaille" }, "★ Sans aucune faute !"),
      fin.cristal && h("p", { class: "cristal-gagne" }, h("span", { class: `cristal ${fin.cristal}`, "aria-hidden": "true" }), "Tu as gagné un cristal !"),
      fin.plafondAtteint && h("p", { class: "douce" }, "Tu as atteint le maximum de points d'entraînement pour aujourd'hui. Les nouvelles quêtes rapportent toujours."),
      h("p", {}, `Tu as maintenant ${fin.etat.points} points.`),
      h("div", { class: "rangee" }, retour, encore)));
    retour.focus();
  });
}

/** Joue une épreuve du début à la fin. La promesse se résout quand la fenêtre est fermée. */
export async function jouerEpreuve(d: Demande): Promise<void> {
  let c: Challenge | undefined;
  try {
    c = await persister(() => api.commencer(d.enfantId, d.quete ? { questId: d.quete.id } : { training: d.zone }), "Impossible de préparer l'épreuve.");
  } catch (e) {
    return signaler(e);
  }
  if (!c) return;
  const titre = d.quete?.titre ?? "Entraînement";
  musique((c.zone === "village" && d.quete?.gardien ? "final" : "combat") as Piste);

  let abandonner: () => void = () => {};
  let mise: Mise | undefined;
  const abandon = new Promise<null>((r) => (abandonner = () => r(null)));
  const quitter = async () => {
    if (await confirmer("Quitter l'épreuve ?", "Si tu quittes, les points de cette épreuve ne sont pas gardés.", "Quitter", "Je continue")) abandonner();
  };
  const f = fenetre("epreuve", titre, () => void quitter());
  const total = d.quete?.gardien ? 5 : 3;
  let coeurs = c.coeurs, index = c.index, nb = c.total, question = c.question;
  const cid = c.id, mode = c.mode, zone = c.zone;

  try {
    for (;;) {
      const scene = FORMAT_DU_MODE[mode] === question.format ? MISES[mode] : duel;
      let envoyer: (a: Answer) => void = () => {};
      const reponse = new Promise<Answer>((r) => (envoyer = r));
      mise = scene({ question, skin: d.skin, zone, gardien: d.quete?.gardien ? d.quete.pnj : undefined, index, total: nb, repondre: envoyer });
      const tete = () => h("header", { class: "tete" }, h("h2", {}, titre), h("span", { class: "avance" }, `Question ${index + 1} sur ${nb}`), coeursDe(coeurs, total), bouton("Quitter", () => void quitter(), { class: "quitter" }));
      const enTete = tete();
      f.corps.replaceChildren(enTete,
        h("div", { class: "enonce" },
          h("p", { class: "consigne" }, question.consigne),
          question.enonce && h("p", { class: "texte-enonce" }, question.enonce),
          question.visuel && dessiner(question.visuel),
          question.indices && h("ul", { class: "indices" }, ...question.indices.map((i) => h("li", {}, i)))),
        mise.el);
      f.el.dataset.format = question.format;
      f.el.scrollTop = 0;
      mise.focus();

      const choisie = await Promise.race([reponse, abandon]);
      if (choisie === null) break;
      // La réponse reste ici tant que le serveur ne l'a pas reçue.
      let r: AnswerResult | undefined;
      try {
        r = await persister(() => api.repondre(d.enfantId, cid, index, choisie), "Ta réponse est gardée : elle partira dès que la connexion revient.");
      } catch (e) {
        // Épreuve périmée (410) ou remplacée depuis un autre appareil (404) : on retourne voir le personnage.
        if (e instanceof ErreurApi && (e.statut === 410 || e.statut === 404)) {
          await message("Cette épreuve est à recommencer", e.statut === 410 ? e.message : "Elle a été remplacée, peut-être depuis un autre appareil. Recommence-la !");
          f.fermer();
          const etat = await persister(() => api.etat(d.enfantId));
          if (etat) d.surEtat(etat);
          break;
        }
        if (e instanceof ErreurApi && e.statut === 409) {
          const etat = await persister(() => api.etat(d.enfantId));
          if (etat) d.surEtat(etat);
          await message("Ta réponse était déjà arrivée", "La connexion a coupé juste après. Retourne voir le personnage pour continuer.");
          break;
        }
        throw e;
      }
      if (!r) break;
      await mise.reagir(r.correct);
      mise.detacher?.();
      son(r.correct ? "Success1" : "Cancel");
      coeurs = r.coeurs;
      enTete.replaceWith(tete());
      if (r.fin) d.surEtat(r.fin.etat);
      let continuer: () => void = () => {};
      const lu = new Promise<boolean>((ok) => (continuer = () => ok(true)));
      const { el, suite } = correction(r, continuer);
      mise.el.classList.add("corrigee");
      f.corps.append(el);
      suite.focus({ preventScroll: true });
      el.scrollIntoView({ block: "end" });
      if ((await Promise.race([lu, abandon])) === null) break;
      if (r.fin) {
        musique("village");
        const encore = await bilan(f, d, c, r.fin);
        f.fermer();
        if (encore) return jouerEpreuve(d);
        break;
      }
      if (!r.suivante) break;
      ({ index, total: nb, question } = r.suivante);
    }
  } catch (e) {
    await signaler(e);
  } finally {
    mise?.detacher?.();
    f.fermer();
  }
}

export function message(titre: string, texte: string): Promise<void> {
  return new Promise((ok) => {
    const f = fenetre("boite", titre, undefined, () => ok());
    const b = bouton("D'accord", () => f.fermer(), { class: "principal" });
    f.corps.append(h("h2", {}, titre), h("p", { role: "status" }, texte), h("div", { class: "rangee" }, b));
    b.focus();
  });
}

export async function signaler(e: unknown): Promise<void> {
  if (e instanceof SessionPerdue) return;
  if (!(e instanceof ErreurApi)) console.error(e);
  await message("Oups", e instanceof Error ? e.message : "Quelque chose n'a pas marché.");
}
