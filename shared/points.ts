/** Règles des points (docs/V0.2.md, section 1). Fonctions pures, instants en millisecondes. */
import type { Difficulte, Voucher } from "./contract";

export const POINTS: Record<Difficulte, number> = { 1: 10, 2: 25, 3: 60 };
export const BONUS: Record<Difficulte, number> = { 1: 50, 2: 150, 3: 400 };
export const PLAFOND_JOUR = 150;
export const PART_REJOUEE = 0.3;
export const LIMITE_ECRAN_DEFAUT = 120;
/** L'amulette ajoute un coeur (quêtes et examens). */
export const coeurs = (gardien: boolean, amulette = false) => (gardien ? 5 : 3) + (amulette ? 1 : 0);

/** Une question revenue après une erreur vaut la moitié, arrondie en dessous. */
export const pointsReponse = (d: Difficulte, reprise = false) => (reprise ? Math.floor(POINTS[d] / 2) : POINTS[d]);
/**
 * Bonus de réussite : celui du niveau, moins celui du meilleur niveau déjà réussi (jamais payé deux fois) ;
 * sans aucune erreur, moitié en plus.
 */
export const bonusQuete = (d: Difficulte, sansFaute: boolean, meilleur?: Difficulte) =>
  (BONUS[d] - (meilleur ? BONUS[meilleur] : 0)) * (sansFaute ? 1.5 : 1);
export const reductibleRestant = (dejaAujourdhui: number) => Math.max(0, PLAFOND_JOUR - dejaAujourdhui);

export type FinEpreuve = {
  /** Somme des points des bonnes réponses. */
  pointsReponses: number;
  niveau: Difficulte;
  /** Quête ou examen réussi à un niveau jamais atteint. Faux pour un rejeu, un échec ou un entraînement. */
  record: boolean;
  /** Meilleur niveau réussi avant cette épreuve. */
  meilleur?: Difficulte;
  sansFaute: boolean;
  /** Points à taux réduit déjà gagnés aujourd'hui (jour de Paris). */
  dejaReduitAujourdhui: number;
};
/** `points` et `bonus` sont à créditer ensemble ; `reduit` s'ajoute au compteur du jour. */
export function gainEpreuve(f: FinEpreuve): { points: number; bonus: number; reduit: number; plafondAtteint: boolean } {
  if (f.record) return { points: f.pointsReponses, bonus: bonusQuete(f.niveau, f.sansFaute, f.meilleur), reduit: 0, plafondAtteint: false };
  const voulu = Math.floor(f.pointsReponses * PART_REJOUEE), restant = reductibleRestant(f.dejaReduitAujourdhui);
  const points = Math.min(voulu, restant);
  return { points, bonus: 0, reduit: points, plafondAtteint: voulu >= restant };
}

/** Le plus qu'une quête puisse encore rapporter à ce niveau, sans faute compris. */
export function gainMaximum(nbQuestions: number, niveau: Difficulte, meilleur: Difficulte | undefined, dejaReduitAujourdhui: number): number {
  const g = gainEpreuve({ pointsReponses: nbQuestions * POINTS[niveau], niveau, record: !meilleur || niveau > meilleur, meilleur, sansFaute: true, dejaReduitAujourdhui });
  return g.points + g.bonus;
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
