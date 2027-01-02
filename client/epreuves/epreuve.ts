/** Déroulement d'une épreuve : questions, correction, fiche après une erreur, récompense. */
import type { Answer, AnswerResult, Challenge, Difficulte, Domaine, Fiche, GameState, Mode, Quest, Zone } from "../../shared/contract";
import { api, ErreurApi, SessionPerdue } from "../api";
import { etoiles, NOMS_NIVEAUX, prof } from "../ecrans/logique";
import { bouton, confirmer, fenetre, h } from "../dom";
import { persister } from "../reseau";
import { musique, type Piste, son } from "../son";
import { bilan } from "./bilan";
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
  /** Absente pour un entraînement ou un examen. */
  quete?: Quest;
  niveau?: Difficulte;
  examen?: Domaine;
  avaitLeBadge?: boolean;
  surEtat(e: GameState): void;
  /** Après un examen sans badge, l'enfant retourne à la leçon. */
  surLecon?(d: Domaine): void;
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

/** Joue une épreuve du début à la fin. La promesse se résout quand la fenêtre est fermée. */
export async function jouerEpreuve(d: Demande): Promise<void> {
  let c: Challenge | undefined;
  try {
    const demande = d.examen ? { examen: d.examen } : d.quete ? { questId: d.quete.id, niveau: d.niveau } : { training: d.zone };
    c = await persister(() => api.commencer(d.enfantId, demande), "Impossible de préparer l'épreuve.");
  } catch (e) {
    await signaler(e);
    // Refusée : un parent a pu changer le programme entre-temps. On remet le jeu à jour.
    const etat = await persister(() => api.etat(d.enfantId)).catch(() => undefined);
    if (etat) d.surEtat(etat);
    return;
  }
  if (!c) return;
  const titre = d.quete?.titre ?? (d.examen ? `Examen : ${prof(d.examen).titre}` : "Entraînement");
  musique((c.zone === "village" && d.quete?.gardien ? "final" : "combat") as Piste);

  let abandonner: () => void = () => {};
  let mise: Mise | undefined;
  const abandon = new Promise<null>((r) => (abandonner = () => r(null)));
  const quitter = async () => {
    if (await confirmer("Quitter l'épreuve ?", "Si tu quittes, les points de cette épreuve ne sont pas gardés.", "Quitter", "Je continue")) abandonner();
  };
  const f = fenetre("epreuve", titre, () => void quitter());
  let coeurs = c.coeurs, index = c.index, nb = c.total, question = c.question;
  const cid = c.id, mode = c.mode, zone = c.zone, total = c.coeursMax;
  /** Le niveau de l'épreuve ; à l'examen, celui de la question (les bases d'abord). */
  const niveau = () => {
    const n = d.examen ? question.difficulte : c.niveau;
    return h("span", { class: "niveau-epreuve", role: "img", "aria-label": `Niveau ${NOMS_NIVEAUX[n].toLowerCase()}`, title: NOMS_NIVEAUX[n] }, etoiles(n));
  };

  try {
    for (;;) {
      const scene = FORMAT_DU_MODE[mode] === question.format ? MISES[mode] : duel;
      let envoyer: (a: Answer) => void = () => {};
      const reponse = new Promise<Answer>((r) => (envoyer = r));
      mise = scene({ question, skin: d.skin, zone, gardien: d.quete?.gardien ? d.quete.pnj : undefined, index, total: nb, repondre: envoyer });
      const tete = () => h("header", { class: "tete" }, h("h2", {}, titre), h("span", { class: "avance" }, `Question ${index + 1} sur ${nb}`), niveau(), coeursDe(coeurs, total), bouton("Quitter", () => void quitter(), { class: "quitter" }));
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
      // un graphique se lit avant de répondre : la mise au point sur la réponse ne doit pas le faire défiler
      if (question.visuel && "titre" in question.visuel) f.el.scrollTop = 0;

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
        const suite = await bilan(f, d, r.fin);
        f.fermer();
        if (suite && "lecon" in suite) d.surLecon?.(suite.lecon);
        else if (suite) return jouerEpreuve({ ...d, niveau: suite.rejouer });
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
