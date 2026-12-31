/** Règles du chapitre « Points » de docs/ARCHITECTURE.md. Fonctions pures, instants en millisecondes. */
import type { Difficulte, Voucher } from "./contract";

export const POINTS: Record<Difficulte, number> = { 1: 10, 2: 20, 3: 35 };
export const BONUS: Record<Difficulte, number> = { 1: 50, 2: 100, 3: 200 };
export const PLAFOND_JOUR = 150;
export const PART_REJOUEE = 0.3;
export const LIMITE_ECRAN_DEFAUT = 120;
export const coeurs = (gardien: boolean) => (gardien ? 5 : 3);

/** Une question revenue après une erreur vaut la moitié, arrondie en dessous. */
export const pointsReponse = (d: Difficulte, reprise = false) => (reprise ? Math.floor(POINTS[d] / 2) : POINTS[d]);
/** Bonus de première réussite ; sans aucune erreur, moitié en plus. */
export const bonusQuete = (d: Difficulte, sansFaute: boolean) => (sansFaute ? BONUS[d] * 1.5 : BONUS[d]);
export const reductibleRestant = (dejaAujourdhui: number) => Math.max(0, PLAFOND_JOUR - dejaAujourdhui);

export type FinEpreuve = {
  /** Somme des points des bonnes réponses. */
  pointsReponses: number;
  difficulte: Difficulte;
  /** Première réussite d'une quête. Faux pour une quête rejouée, échouée ou un entraînement. */
  premiereReussite: boolean;
  sansFaute: boolean;
  /** Points à taux réduit déjà gagnés aujourd'hui (jour de Paris). */
  dejaReduitAujourdhui: number;
};
/** `points` et `bonus` sont à créditer ensemble ; `reduit` s'ajoute au compteur du jour. */
export function gainEpreuve(f: FinEpreuve): { points: number; bonus: number; reduit: number; plafondAtteint: boolean } {
  if (f.premiereReussite) return { points: f.pointsReponses, bonus: bonusQuete(f.difficulte, f.sansFaute), reduit: 0, plafondAtteint: false };
  const voulu = Math.floor(f.pointsReponses * PART_REJOUEE), restant = reductibleRestant(f.dejaReduitAujourdhui);
  const points = Math.min(voulu, restant);
  return { points, bonus: 0, reduit: points, plafondAtteint: voulu >= restant };
}

const PARIS = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
function heureDeParis(instant: number) {
  const p = Object.fromEntries(PARIS.formatToParts(instant).map((x) => [x.type, x.value]));
  return { jour: `${p.year}-${p.month}-${p.day}`, enUtc: Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) };
}

/** Jour de Paris au format « AAAA-MM-JJ ». */
export const jourParis = (instant: number) => heureDeParis(instant).jour;

/** Jour (« AAAA-MM-JJ ») du lundi de la semaine en cours à Paris. */
export function lundiParis(instant: number): string {
  const d = new Date(`${jourParis(instant)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Instant du lundi 0 h (heure de Paris) qui ouvre la semaine. Minuit n'est jamais touché par le changement d'heure. */
export function debutSemaineParis(instant: number): number {
  const minuitUtc = Date.parse(`${lundiParis(instant)}T00:00:00Z`);
  const decalage = (t: number) => heureDeParis(t).enUtc - t;
  return minuitUtc - decalage(minuitUtc - decalage(minuitUtc));
}

/** Minutes d'écran prises cette semaine : bons en attente compris, bons refusés exclus. */
export function minutesCetteSemaine(bons: Pick<Voucher, "minutes" | "statut" | "creeLe">[], maintenant: number): number {
  const debut = debutSemaineParis(maintenant);
  return bons.filter((b) => b.statut !== "refuse" && b.creeLe >= debut && b.creeLe <= maintenant).reduce((s, b) => s + (b.minutes ?? 0), 0);
}
