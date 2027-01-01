/** Ce que disent les personnages, avant de lancer (ou non) l'épreuve. */
import type { Difficulte, GameState, Mode, Quest } from "../../shared/contract";
import type { Outil } from "../../shared/professeurs";
import { bouton, fenetre, h, sprite, visage } from "../dom";
import { BOSS } from "../monde/boss";
import { SECRETS } from "../monde/lieux";
import { son } from "../son";
import { aReussirDabord, OU, profDeLOutil } from "./logique";
import { choixDuNiveau } from "./niveaux";

const EPREUVES: Record<Mode, string> = { dalles: "Les dalles", duel: "Un duel", coffre: "Le cadenas", grenouille: "La grenouille", mots: "Les mots gravés", gue: "Le gué" };

type Scene = {
  nom: string; portrait: HTMLElement; sousTitre?: string; lignes: string[];
  /** Ce qui suit la dernière réplique ; sans cela, un simple bouton pour refermer. */
  final?: (fermer: () => void) => HTMLElement[];
};

/** Une fenêtre de dialogue : les répliques l'une après l'autre, puis ce qu'on propose. */
export function replique({ nom, portrait, sousTitre, lignes, final }: Scene): void {
  let i = 0;
  const f = fenetre("dialogue", nom);
  const texte = h("p", { class: "replique", "aria-live": "polite" });
  const actions = h("div", { class: "rangee" });
  f.corps.append(h("div", { class: "parole" }, portrait, h("div", {}, h("strong", {}, nom), sousTitre && h("span", { class: "sous-titre" }, sousTitre), texte)), actions);

  const afficher = () => {
    texte.textContent = lignes[i];
    if (i < lignes.length - 1) {
      actions.replaceChildren(bouton("Suivant", () => {
        i++;
        son("Menu1");
        afficher();
      }, { class: "principal suivant" }), bouton("Plus tard", f.fermer, { class: "plus-tard" }));
    } else actions.replaceChildren(...(final ? final(f.fermer) : [bouton("D'accord", f.fermer, { class: "principal" })]));
    actions.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true });
  };
  son("Accept");
  afficher();
}

const coffre = () => sprite("/assets/decor/Coffre.png", 16, 16, 2, 1, 4, "visage");
/** Le visage d'un personnage ; un coffre pour les quêtes au trésor. */
export const portrait = (pnj: string) => (pnj.startsWith("Tresor-") ? coffre() : visage(pnj in BOSS ? "boss" : "heros", pnj));

export function parler(q: Quest, etat: GameState, commencer: (n: Difficulte) => void): void {
  const e = etat.quetes.find((x) => x.id === q.id);
  const statut = e?.statut ?? "verrouillee";
  const ouverte = statut === "disponible" || statut === "reussie";
  const lignes = statut === "hors_programme"
    ? ["Cette aventure n'est pas à ton programme en ce moment.", q.gardien ? "Ce n'est pas un souci : le grand défi ne te demandera pas mon cristal." : "Va voir les autres habitants, ils t'attendent !"]
    : statut === "verrouillee" ? ["Pas encore ! J'ai besoin que tu sois plus fort.", aReussirDabord(q, etat)]
      : statut === "reussie" ? [...q.dialogue.succes, "Tu veux rejouer ? Un niveau plus difficile rapporte bien plus."] : q.dialogue.intro;
  replique({
    nom: q.pnjNom,
    portrait: portrait(q.pnj),
    sousTitre: `${q.titre} · ${EPREUVES[q.mode]} · ${q.nbQuestions} questions`,
    lignes,
    ...(ouverte && {
      final: (fermer: () => void) => [choixDuNiveau(q, e, (n) => {
        fermer();
        commencer(n);
      }), bouton("Plus tard", fermer, { class: "plus-tard" })],
    }),
  });
}

const OBSTACLES: Record<string, { nom: string; barre: string }> = {
  tronc: { nom: "Un gros tronc", barre: "Un gros tronc barre le passage." },
  rocher: { nom: "Un gros rocher", barre: "Un rocher bouche l'entrée de la mine." },
  mur: { nom: "Un mur fissuré", barre: "Ce mur est fissuré, mais tes mains n'y peuvent rien." },
  barque: { nom: "Une barque", barre: "La barque attend, sans sa rame. Au loin, on devine une île." },
};

/** Sans l'outil : l'obstacle dit quel professeur aller voir. */
export function obstacle(id: string, outil: Outil, coupe: boolean): void {
  const p = profDeLOutil(outil), lieu = SECRETS.find((s) => s.outil === outil)!;
  replique({
    nom: OBSTACLES[id].nom,
    portrait: h("img", { class: "visage", src: "/assets/ui/Scroll.png", alt: "", width: 76, height: 76 }),
    lignes: coupe ? [OBSTACLES[id].barre, `Ce passage reste fermé pour l'instant : l'examen de ${p.titre.toLowerCase()} n'est pas à ton programme.`]
      : [OBSTACLES[id].barre, `Il te faut ${p.outilNom}. Va voir ${p.nom}, ${OU[p.zone]} : réussis son examen de ${p.titre.toLowerCase()}.`, `On raconte qu'il y a un trésor là-bas : ${lieu.nom.toLowerCase()}.`],
  });
}
