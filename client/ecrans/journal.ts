/** Journal des quêtes : tout ce qu'il reste à faire, et la quête suivie par la flèche. */
import type { GameState, QuestStatus, Zone } from "../../shared/contract";
import { QUETES } from "../../shared/quetes";
import { bouton, fenetre, h } from "../dom";

export const REGIONS: Record<Zone, string> = { village: "Le village", foret: "La forêt des mots", montagne: "La montagne des nombres", ruines: "Les ruines du temps", port: "Le port anglais" };
export const ETATS: Record<QuestStatus, string> = { disponible: "! À faire", verrouillee: "🔒 Verrouillée", reussie: "✓ Réussie", hors_programme: "Hors programme" };

export function ouvrirJournal(etat: GameState, suivie: string | undefined, suivre: (id: string) => void): void {
  const f = fenetre("panneau journal", "Journal des quêtes");
  const statut = new Map(etat.quetes.map((q) => [q.id, q]));
  const sections = (Object.keys(REGIONS) as Zone[]).map((zone) => {
    const quetes = QUETES.filter((q) => q.zone === zone);
    const faites = quetes.filter((q) => statut.get(q.id)?.statut === "reussie").length;
    return h("section", {}, h("h3", {}, REGIONS[zone], h("span", {}, ` ${faites} sur ${quetes.length}`)),
      h("ul", {}, ...quetes.map((q) => {
        const s = statut.get(q.id)?.statut ?? "verrouillee";
        return h("li", { class: s },
          h("span", { class: "quete" }, h("strong", {}, q.titre), h("span", {}, `${q.pnjNom}${q.gardien ? " (gardien)" : ""}`)),
          h("span", { class: "etat" }, ETATS[s], statut.get(q.id)?.sansFaute ? " ★ sans faute" : ""),
          bouton(q.id === suivie ? "★ Suivie" : "Suivre", () => {
            suivre(q.id);
            f.fermer();
          }, { "aria-pressed": String(q.id === suivie), "data-quete": q.id, "aria-label": `Suivre la quête ${q.titre}` }));
      })));
  });
  const fermer = bouton("Fermer", f.fermer, { class: "fermer" });
  f.corps.append(h("header", { class: "tete" }, h("h2", {}, "Journal des quêtes"), fermer), ...sections);
  fermer.focus();
}
