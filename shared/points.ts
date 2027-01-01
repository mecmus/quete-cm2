/** Règles des points (docs/V0.2.md, section 1). Fonctions pures, instants en millisecondes. */
import type { Difficulte, Voucher } from "./contract";

export const POINTS: Record<Difficulte, number> = { 1: 5, 2: 13, 3: 30 };
export const BONUS: Record<Difficulte, number> = { 1: 25, 2: 75, 3: 200 };
export const PLAFOND_JOUR = 75;
/** « plein » : niveau jamais atteint. « rejeu » et « maitrise » : parts réduites des points de réponses, sans bonus. */
export type Tarif = "plein" | "rejeu" | "maitrise";
/** En pour cent des points de réponses. */
export const PART_REDUITE: Record<Exclude<Tarif, "plein">, number> = { rejeu: 30, maitrise: 10 };
export const LIMITE_ECRAN_DEFAUT = 120;
/** L'amulette ajoute un coeur (quêtes et examens). */
export const coeurs = (gardien: boolean, amulette = false) => (gardien ? 5 : 3) + (amulette ? 1 : 0);

/** Une question revenue après une erreur vaut la moitié, arrondie en dessous. */
export const pointsReponse = (d: Difficulte, reprise = false) => (reprise ? Math.floor(POINTS[d] / 2) : POINTS[d]);
/**
 * Bonus de réussite : celui du niveau, moins celui du meilleur niveau déjà réussi (jamais payé deux fois) ;
 * sans aucune erreur, moitié en plus (arrondi à l'entier le plus proche, le demi monte).
 */
export const bonusQuete = (d: Difficulte, sansFaute: boolean, meilleur?: Difficulte) =>
  Math.round((BONUS[d] - (meilleur ? BONUS[meilleur] : 0)) * (sansFaute ? 1.5 : 1));
export const reductibleRestant = (dejaAujourdhui: number) => Math.max(0, PLAFOND_JOUR - dejaAujourdhui);

/** Ce qu'un enfant a déjà réussi d'une quête ou d'un examen. */
export type Acquis = {
  /** Meilleur niveau réussi. */
  niveau?: Difficulte;
  /** Réussites niveau par niveau. */
  niveaux?: Partial<Record<Difficulte, { reussites: number; sansFaute: boolean }>>;
  /** Examen dont le badge est obtenu. */
  badge?: boolean;
};
export type Reussite = Required<Pick<Acquis, "niveau" | "niveaux">> & { sansFaute: boolean };

/** Réussi sans faute ou deux fois, dépassé par un niveau supérieur, ou couronné par le badge. */
export function estMaitrise(niveau: Difficulte, a: Acquis): boolean {
  const ici = a.niveaux?.[niveau];
  return !!a.badge || (a.niveau ?? 0) > niveau || !!ici?.sansFaute || (ici?.reussites ?? 0) >= 2;
}

export type FinEpreuve = {
  /** Somme des points des bonnes réponses. */
  pointsReponses: number;
  niveau: Difficulte;
  reussie: boolean;
  /** Acquis avant cette épreuve ; absent pour un entraînement. */
  acquis?: Acquis;
  sansFaute: boolean;
  /** Points à taux réduit déjà gagnés aujourd'hui (jour de Paris). */
  dejaReduitAujourdhui: number;
};
/** Seul endroit qui choisit le tarif : le crédit réel et le gain affiché passent par ici. */
function tarif({ niveau, reussie, acquis }: FinEpreuve): Tarif {
  if (!acquis) return "rejeu";
  if (reussie && (!acquis.niveau || niveau > acquis.niveau)) return "plein";
  return estMaitrise(niveau, acquis) ? "maitrise" : "rejeu";
}
/** `points` et `bonus` sont à créditer ensemble ; `reduit` s'ajoute au compteur du jour. */
export function gainEpreuve(f: FinEpreuve): { tarif: Tarif; points: number; bonus: number; reduit: number; plafondAtteint: boolean } {
  const t = tarif(f);
  if (t === "plein") return { tarif: t, points: f.pointsReponses, bonus: bonusQuete(f.niveau, f.sansFaute, f.acquis?.niveau), reduit: 0, plafondAtteint: false };
  const voulu = Math.floor((f.pointsReponses * PART_REDUITE[t]) / 100), restant = reductibleRestant(f.dejaReduitAujourdhui);
  const points = Math.min(voulu, restant);
  return { tarif: t, points, bonus: 0, reduit: points, plafondAtteint: voulu >= restant };
}

/** Le plus qu'une quête puisse encore rapporter à ce niveau, sans faute compris. */
export function gainMaximum(nbQuestions: number, niveau: Difficulte, acquis: Acquis | undefined, dejaReduitAujourdhui: number): number {
  const g = gainEpreuve({ pointsReponses: nbQuestions * POINTS[niveau], niveau, reussie: true, acquis: acquis ?? {}, sansFaute: true, dejaReduitAujourdhui });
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
