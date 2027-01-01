/** Journal des quêtes : tout ce qu'il reste à faire, et la quête suivie par la flèche. */
import type { GameState, Quest, QuestStatus, Zone } from "../../shared/contract";
import { QUETES } from "../../shared/quetes";
import { bouton, fenetre, h } from "../dom";
import { etoiles } from "./logique";

export const REGIONS: Record<Zone, string> = { village: "Le village", foret: "La forêt des mots", montagne: "La montagne des nombres", ruines: "Les ruines du temps", port: "Le port anglais" };
export const ETATS: Record<QuestStatus, string> = { disponible: "! À faire", verrouillee: "🔒 Verrouillée", reussie: "✓ Réussie", hors_programme: "Hors programme" };

const qui = (q: Quest) => `${q.pnjNom}${q.gardien ? " (gardien)" : ""}`;

export function ouvrirJournal(etat: GameState, suivie: string | undefined, suivre: (id: string) => void): void {
  const f = fenetre("panneau journal", "Journal des quêtes");
  const etats = new Map(etat.quetes.map((q) => [q.id, q]));
  const statut = (q: Quest) => etats.get(q.id)?.statut ?? "verrouillee";

  const ligne = (q: Quest) => {
    const s = statut(q), e = etats.get(q.id);
    return h("li", { class: s },
      h("span", { class: "quete" }, h("strong", {}, q.titre), h("span", {}, qui(q))),
      h("span", { class: "etat" }, ETATS[s], e?.niveau ? ` ${etoiles(e.niveau)}` : "", e?.sansFaute ? " · sans faute" : ""),
      bouton(q.id === suivie ? "★ Suivie" : "Suivre", () => {
        suivre(q.id);
        f.fermer();
      }, { "aria-pressed": String(q.id === suivie), "data-quete": q.id, "aria-label": `Suivre la quête ${q.titre}` }));
  };

  const sections = (Object.keys(REGIONS) as Zone[]).map((zone) => {
    const quetes = QUETES.filter((q) => q.zone === zone && statut(q) !== "hors_programme");
    if (!quetes.length) return "";
    const faites = quetes.filter((q) => statut(q) === "reussie").length;
    return h("section", {}, h("h3", {}, REGIONS[zone], h("span", {}, ` ${faites} sur ${quetes.length}`)), h("ul", {}, ...quetes.map(ligne)));
  });

  // Ce que le programme met de côté : rangé à part, sans rien à réussir ni rien de raté.
  const coupees = QUETES.filter((q) => statut(q) === "hors_programme");
  const aCote = coupees.length ? h("details", { class: "hors-programme" },
    h("summary", {}, `Pas à ton programme en ce moment (${coupees.length})`),
    h("p", {}, "Ces aventures se reposent. Rien n'est perdu : tu les retrouveras si le programme change."),
    h("ul", {}, ...coupees.map((q) => h("li", { "data-quete": q.id }, h("span", { class: "quete" }, h("strong", {}, q.titre), h("span", {}, `${REGIONS[q.zone]} · ${qui(q)}`)))))) : "";

  const fermer = bouton("Fermer", f.fermer, { class: "fermer" });
  f.corps.append(h("header", { class: "tete" }, h("h2", {}, "Journal des quêtes"), fermer), ...sections, aCote);
  fermer.focus();
}
