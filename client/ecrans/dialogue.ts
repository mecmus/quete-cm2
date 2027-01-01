/** Ce que disent les personnages, avant de lancer (ou non) l'épreuve. */
import type { Mode, Quest, QuestStatus } from "../../shared/contract";
import type { Outil } from "../../shared/professeurs";
import { QUETES } from "../../shared/quetes";
import { bouton, fenetre, h, sprite, visage } from "../dom";
import { BOSS } from "../monde/boss";
import { SECRETS } from "../monde/lieux";
import { son } from "../son";

const EPREUVES: Record<Mode, string> = { dalles: "Les dalles", duel: "Un duel", coffre: "Le cadenas", grenouille: "La grenouille", mots: "Les mots gravés", gue: "Le gué" };

type Scene = { nom: string; portrait: HTMLElement; sousTitre?: string; lignes: string[]; action?: { texte: string; faire(): void }; fin?: string };

/** Une fenêtre de dialogue : les répliques l'une après l'autre, puis l'action proposée. */
export function replique({ nom, portrait, sousTitre, lignes, action, fin = "D'accord" }: Scene): void {
  let i = 0;
  const f = fenetre("dialogue", nom);
  const texte = h("p", { class: "replique", "aria-live": "polite" });
  const actions = h("div", { class: "rangee" });
  f.corps.append(h("div", { class: "parole" }, portrait, h("div", {}, h("strong", {}, nom), sousTitre && h("span", { class: "sous-titre" }, sousTitre), texte)), actions);

  const afficher = () => {
    texte.textContent = lignes[i];
    const dernier = i === lignes.length - 1;
    const principal = !dernier
      ? bouton("Suivant", () => {
        i++;
        son("Menu1");
        afficher();
      }, { class: "principal suivant" })
      : action
        ? bouton(action.texte, () => {
          f.fermer();
          action.faire();
        }, { class: "principal commencer" })
        : bouton(fin, f.fermer, { class: "principal" });
    actions.replaceChildren(principal, ...(dernier && !action ? [] : [bouton("Plus tard", f.fermer, { class: "plus-tard" })]));
    principal.focus();
  };
  son("Accept");
  afficher();
}

const coffre = () => sprite("/assets/decor/Coffre.png", 16, 16, 2, 1, 4, "visage");
/** Le visage d'un personnage ; un coffre pour les quêtes au trésor. */
export const portrait = (pnj: string) => (pnj.startsWith("Tresor-") ? coffre() : visage(pnj in BOSS ? "boss" : "heros", pnj));

export function parler(q: Quest, statut: QuestStatus, reussies: Set<string>, commencer: () => void): void {
  const manquantes = q.prerequis.filter((p) => !reussies.has(p)).map((p) => QUETES.find((x) => x.id === p)!);
  const lignes = statut === "verrouillee"
    ? ["Pas encore ! J'ai besoin que tu sois plus fort.", manquantes.length ? `Réussis d'abord : ${manquantes.map((m) => `« ${m.titre} »`).join(", ")}.` : "Reviens un peu plus tard."]
    : statut === "reussie" ? [...q.dialogue.succes, "Tu veux rejouer pour t'entraîner ? Tu gagneras moins de points."] : q.dialogue.intro;
  replique({
    nom: q.pnjNom,
    portrait: portrait(q.pnj),
    sousTitre: `${q.titre} · ${EPREUVES[q.mode]} · ${q.nbQuestions} questions`,
    lignes,
    action: statut === "verrouillee" ? undefined : { texte: statut === "reussie" ? "Rejouer" : "Commencer", faire: commencer },
  });
}

/** Un coffre sans quête au catalogue. */
export function coffreFerme(): void {
  replique({ nom: "Le coffre au trésor", portrait: coffre(), lignes: ["Le coffre est encore fermé à clé.", "Son épreuve arrive bientôt. Bravo d'être venu jusqu'ici !"] });
}

const OBSTACLES: Record<string, { nom: string; barre: string }> = {
  tronc: { nom: "Un gros tronc", barre: "Un gros tronc barre le passage." },
  rocher: { nom: "Un gros rocher", barre: "Un rocher bouche l'entrée de la mine." },
  mur: { nom: "Un mur fissuré", barre: "Ce mur est fissuré, mais tes mains n'y peuvent rien." },
  barque: { nom: "Une barque", barre: "La barque attend, sans sa rame. Au loin, on devine une île." },
};

/** Sans l'outil : l'obstacle dit quel professeur aller voir. */
export function obstacle(id: string, outil: Outil, professeur: { nom: string; titre: string; zone: string; outilNom: string }, coupe = false): void {
  const ou = { village: "au village", foret: "dans la forêt", montagne: "dans la montagne", ruines: "dans les ruines", port: "au port" }[professeur.zone];
  const lieu = SECRETS.find((s) => s.outil === outil)!;
  replique({
    nom: OBSTACLES[id].nom,
    portrait: h("img", { class: "visage", src: "/assets/ui/Scroll.png", alt: "", width: 76, height: 76 }),
    lignes: coupe ? [OBSTACLES[id].barre, `Ce passage reste fermé pour l'instant : l'examen de ${professeur.titre.toLowerCase()} n'est pas à ton programme.`] : [OBSTACLES[id].barre, `Il te faut ${professeur.outilNom}. Va voir ${professeur.nom}, ${ou} : réussis son examen de ${professeur.titre.toLowerCase()}.`, `On raconte qu'il y a un trésor là-bas : ${lieu.nom.toLowerCase()}.`],
  });
}
