/** Ce que les écrans déduisent de l'état de la partie. Sans DOM : cela se teste seul. */
import type { Difficulte, Domaine, GameState, Matiere, Outil, Quest, QuestStatus, Zone } from "../../shared/contract";
import { DOMAINES, PROFESSEURS } from "../../shared/professeurs";
import { QUETES } from "../../shared/quetes";

export type EtatQuete = GameState["quetes"][number];

export const NOMS_NIVEAUX: Record<Difficulte, string> = { 1: "Facile", 2: "Moyen", 3: "Difficile" };
export const etoiles = (n: Difficulte) => "★".repeat(n);

export const prof = (d: Domaine) => PROFESSEURS.find((p) => p.domaine === d)!;
export const profDeLOutil = (o: Outil) => PROFESSEURS.find((p) => p.outil === o)!;
export const OU: Record<Zone, string> = { village: "au village", foret: "dans la forêt", montagne: "dans la montagne", ruines: "dans les ruines", port: "au port" };

/** Ce que fait chaque outil, et où aller s'en servir. */
export const OUTILS: Record<Outil, { effet: string; ou: string }> = {
  hache: { effet: "Fend les gros troncs.", ou: "Au sud-ouest de la forêt, des troncs cachent une clairière secrète." },
  pioche: { effet: "Brise les gros rochers.", ou: "Au nord-ouest de la montagne, un rocher bouche une mine." },
  marteau: { effet: "Abat les murs fissurés.", ou: "Au sud-est des ruines, un mur fissuré cache une crypte." },
  rame: { effet: "Fait avancer la barque.", ou: "À l'est du port, la barque t'attend pour gagner l'île au trésor." },
  epee: { effet: "Un seul coup fait fuir un monstre.", ou: "Hors du village, quand un monstre approche." },
  arc: { effet: "Fait fuir un monstre de loin.", ou: "Hors du village, vise un monstre et agis." },
  amulette: { effet: "Ajoute un cœur aux quêtes et aux examens.", ou: "Elle agit toute seule, partout." },
  bottes: { effet: "Tu marches bien plus vite.", ou: "Elles agissent toutes seules, partout." },
};

export type ChoixNiveau = { niveau: Difficulte; max: number; reussi: boolean; maitrise: boolean; part: number };

/** Les niveaux jouables avec ce qu'ils peuvent encore rapporter ; `part` compare chacun au plus généreux. */
export function choixNiveaux(q: Quest, e: EtatQuete | undefined): ChoixNiveau[] {
  const gains = q.niveaux.map((niveau) => {
    const g = e?.gains.find((x) => x.niveau === niveau);
    return { niveau, max: g?.max ?? 0, maitrise: !!g?.maitrise };
  });
  const plus = Math.max(1, ...gains.map((g) => g.max));
  return gains.map((g) => ({ ...g, reussi: e?.niveau !== undefined && g.niveau <= e.niveau, part: g.max / plus }));
}

/** Après une réussite : le niveau juste au-dessus, s'il n'a jamais été réussi. */
export function niveauAuDessus(q: Quest, e: EtatQuete | undefined, joue: Difficulte): ChoixNiveau | undefined {
  return choixNiveaux(q, e).find((c) => c.niveau > joue && !c.reussi);
}

/** Ce que propose le personnage d'une quête déjà réussie. Maîtriser est une réussite : on félicite, puis on propose. */
export function invitation(q: Quest, e: EtatQuete | undefined): string {
  const choix = choixNiveaux(q, e);
  if (choix.every((c) => c.maitrise)) return "Tu maîtrises toute cette quête, bravo ! D'autres quêtes t'attendent.";
  if (choix.some((c) => c.maitrise)) return "Bravo pour ce que tu maîtrises ! Essaie un niveau plus difficile : il rapporte bien plus.";
  return choix.length > 1 ? "Tu veux rejouer ? Un niveau plus difficile rapporte bien plus." : "Tu veux rejouer ?";
}

/** La marque d'un personnage, d'après les quêtes qu'il donne. */
export function statutPersonnage(statuts: QuestStatus[]): QuestStatus | undefined {
  return (["disponible", "verrouillee", "reussie", "hors_programme"] as const).find((s) => statuts.includes(s));
}

const gardienDe = (z: Zone) => QUETES.find((q) => q.gardien && q.zone === z)!;

export type Cristal = { zone: Zone; etat: "gagne" | "a_gagner" | "hors_programme" };
export function cristaux(etat: GameState): Cristal[] {
  return (["foret", "montagne", "ruines", "port"] as const).map((zone) => {
    const coupe = etat.quetes.find((q) => q.id === gardienDe(zone).id)?.statut === "hors_programme";
    return { zone, etat: etat.cristaux.includes(zone) ? "gagne" : coupe ? "hors_programme" : "a_gagner" };
  });
}
export function resumeCristaux(c: Cristal[]): string {
  const hors = c.filter((x) => x.etat === "hors_programme").length, gagnes = c.filter((x) => x.etat === "gagne").length;
  return `${gagnes} ${gagnes > 1 ? "cristaux" : "cristal"} sur ${c.length - hors}${hors ? ` (${hors} hors programme)` : ""}`;
}

/** Pourquoi une quête verrouillée l'est encore. Les quêtes hors programme ne sont jamais réclamées. */
export function aReussirDabord(q: Quest, etat: GameState): string {
  const statut = new Map(etat.quetes.map((x) => [x.id, x.statut]));
  if (q.gardien && q.zone !== "village") {
    const region = QUETES.filter((x) => x.zone === q.zone && !x.gardien && !x.tresor && statut.get(x.id) !== "hors_programme");
    const n = Math.min(4, region.length) - region.filter((x) => statut.get(x.id) === "reussie").length;
    return n > 0 ? `Réussis encore ${n} quête${n > 1 ? "s" : ""} de cette région.` : "Reviens un peu plus tard.";
  }
  const manquantes = q.prerequis.filter((id) => statut.get(id) !== "reussie" && statut.get(id) !== "hors_programme");
  return manquantes.length ? `Réussis d'abord : ${manquantes.map((id) => `« ${QUETES.find((x) => x.id === id)!.titre} »`).join(", ")}.` : "Reviens un peu plus tard.";
}

export type IssueExamen = "badge" | "deja" | "sans_badge" | "echec";
export function issueExamen(fin: { reussie: boolean; badge?: Domaine }, avaitLeBadge: boolean): IssueExamen {
  if (fin.badge) return "badge";
  if (!fin.reussie) return "echec";
  return avaitLeBadge ? "deja" : "sans_badge";
}

export const MATIERES: Record<Matiere, string> = { francais: "Français", maths: "Maths", histoire: "Histoire", anglais: "Anglais" };
export const domainesDe = (m: Matiere) => PROFESSEURS.filter((p) => p.matiere === m).map((p) => p.domaine);

export type Coche = "tout" | "partie" | "rien";
export function cocheMatiere(m: Matiere, actifs: Domaine[]): Coche {
  const n = domainesDe(m).filter((d) => actifs.includes(d)).length;
  return n === 0 ? "rien" : n === domainesDe(m).length ? "tout" : "partie";
}
/** Les domaines actifs après avoir coché ou décoché toute une matière, dans l'ordre du contrat. */
export function basculerMatiere(m: Matiere, coche: boolean, actifs: Domaine[]): Domaine[] {
  const siens = domainesDe(m);
  return DOMAINES.filter((d) => (siens.includes(d) ? coche : actifs.includes(d)));
}
