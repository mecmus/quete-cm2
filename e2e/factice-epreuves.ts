/** Les épreuves du faux serveur : mêmes refus, mêmes messages et mêmes règles que server/epreuves.ts. */
import { randomUUID } from "node:crypto";
import type { AnswerResult, Challenge, Child, Difficulte, Domaine, GameState, Matiere, Outil, Position, Quest, Zone } from "../shared/contract";
import { SUJETS_DOMAINE } from "../shared/domaines";
import { fiche, genererExamen, genererSerie, type Question } from "../shared/moteur";
import { coeurs, gainEpreuve, pointsReponse, type Reussite } from "../shared/points";
import { DOMAINES, PROFESSEURS } from "../shared/professeurs";
import { formatsQuete, QUETES } from "../shared/quetes";
import { statuts, sujetsEntrainement, tirage } from "../shared/regles";

export type Joueur = {
  enfant: Child; points: number; cumules: number; reduit: number; reussies: Map<string, Reussite>;
  skins: Set<string>; compagnons: Set<string>; compagnon?: string; position?: Position; badges: Set<Domaine>; domaines: Domaine[];
  stats: Map<Matiere, [number, number]>; erreurs: Map<string, number>;
};
export type Epreuve = {
  id: string; joueur: string; quete?: Quest; domaine?: Domaine; zone: Zone; niveau: Difficulte;
  file: { q: Question; reprise: boolean }[]; index: number; coeurs: number; gagnes: number; erreurs: number;
};
export type Demande = { questId?: string; niveau?: Difficulte; training?: Zone; examen?: Domaine };

export const badgesDe = (j: Joueur) => DOMAINES.filter((d) => j.badges.has(d));
export const outilsDe = (j: Joueur): Outil[] => PROFESSEURS.filter((p) => j.badges.has(p.domaine)).map((p) => p.outil);
export const statutsDe = (j: Joueur) => statuts(j.reussies, j.domaines, outilsDe(j));

export function commencer(j: Joueur, d: Demande): { epreuve: Epreuve; challenge: Challenge } | { code: number; error: string } {
  const amulette = outilsDe(j).includes("amulette");
  let quete: Quest | undefined, domaine: Domaine | undefined, zone: Zone, niveau: Difficulte = 2, vies = coeurs(false);
  let questions: Question[];
  if (d.training) {
    zone = d.training;
    questions = genererSerie({ sujets: sujetsEntrainement(zone, j.domaines), difficulte: niveau, n: 3 });
  } else if (d.examen) {
    domaine = d.examen;
    if (!j.domaines.includes(domaine)) return { code: 403, error: "Cet examen n'est pas à ton programme." };
    zone = PROFESSEURS.find((p) => p.domaine === domaine)!.zone;
    vies = coeurs(false, amulette);
    questions = genererExamen(SUJETS_DOMAINE[domaine]);
  } else {
    quete = QUETES.find((q) => q.id === d.questId);
    if (!quete) return { code: 404, error: "Cette quête n'existe pas." };
    const statut = statutsDe(j).get(quete.id);
    if (statut === "hors_programme") return { code: 403, error: "Cette quête n'est pas à ton programme." };
    if (quete.tresor && !outilsDe(j).includes(quete.tresor.outil)) return { code: 403, error: "Il te manque l'outil pour arriver jusqu'ici." };
    if (statut === "verrouillee") return { code: 403, error: "Cette quête est encore fermée." };
    niveau = d.niveau ?? quete.niveaux[0];
    if (!quete.niveaux.includes(niveau)) return { code: 400, error: "Ce niveau n'existe pas pour cette quête." };
    zone = quete.zone;
    vies = coeurs(!!quete.gardien, amulette);
    questions = genererSerie({ sujets: tirage(quete, j.domaines), formats: formatsQuete(quete.id, niveau), difficulte: niveau, n: quete.nbQuestions });
  }
  const epreuve: Epreuve = { id: randomUUID(), joueur: j.enfant.id, quete, domaine, zone, niveau, file: questions.map((q) => ({ q, reprise: false })), index: 0, coeurs: vies, gagnes: 0, erreurs: 0 };
  return {
    epreuve,
    challenge: {
      id: epreuve.id, mode: quete?.mode ?? "duel", zone, ...(quete && { questId: quete.id }), ...(domaine && { domaine }),
      niveau, coeurs: vies, coeursMax: vies, total: questions.length, index: 0, question: questions[0].publique,
    },
  };
}

const MATIERE_DU_COURS: Record<string, Matiere> = {
  conjugaison: "francais", orthographe: "francais", grammaire: "francais", calcul: "maths", geometrie: "maths", mesures: "maths", fractions: "maths", histoire: "histoire", anglais: "anglais",
};

export function repondre(j: Joueur, e: Epreuve, reponse: string, etat: () => GameState): AnswerResult {
  const { q, reprise } = e.file[e.index];
  const correct = q.corriger(reponse);
  const matiere = MATIERE_DU_COURS[q.cours?.split("/")[0] ?? ""];
  if (matiere) {
    const [n, justes] = j.stats.get(matiere) ?? [0, 0];
    j.stats.set(matiere, [n + 1, justes + Number(correct)]);
  }
  if (correct) e.gagnes += pointsReponse(q.publique.difficulte, reprise);
  else {
    e.coeurs--;
    e.erreurs++;
    if (q.cours) j.erreurs.set(q.cours, (j.erreurs.get(q.cours) ?? 0) + 1);
    if (!reprise) e.file.push({ q, reprise: true });
  }
  e.index++;
  const resultat: AnswerResult = { correct, solution: q.solution, explication: q.explication, fiche: correct ? undefined : fiche(q.cours ?? ""), coeurs: e.coeurs };
  if (e.coeurs > 0 && e.index < e.file.length) resultat.suivante = { index: e.index, total: e.file.length, question: e.file[e.index].q.publique };
  else resultat.fin = terminer(j, e, etat);
  return resultat;
}

function terminer(j: Joueur, e: Epreuve, etat: () => GameState): NonNullable<AnswerResult["fin"]> {
  const q = e.quete, reussie = e.coeurs > 0, sansFaute = reussie && e.erreurs === 0;
  const cle = q?.id ?? (e.domaine && `examen-${e.domaine}`);
  const avant = cle ? j.reussies.get(cle) : undefined;
  const acquis = cle ? { ...avant, badge: !!e.domaine && j.badges.has(e.domaine) } : undefined;
  const g = gainEpreuve({ pointsReponses: e.gagnes, niveau: e.niveau, reussie, acquis, sansFaute, dejaReduitAujourdhui: j.reduit });
  const premiere = g.tarif === "plein" && !avant;
  j.points += g.points + g.bonus;
  j.cumules += g.points + g.bonus;
  j.reduit += g.reduit;
  if (cle && reussie) {
    const ici = avant?.niveaux[e.niveau];
    j.reussies.set(cle, {
      sansFaute: sansFaute || !!avant?.sansFaute,
      niveau: avant && avant.niveau > e.niveau ? avant.niveau : e.niveau,
      niveaux: { ...avant?.niveaux, [e.niveau]: { reussites: (ici?.reussites ?? 0) + 1, sansFaute: sansFaute || !!ici?.sansFaute } },
    });
  }
  let badge: Domaine | undefined;
  if (e.domaine && reussie && e.erreurs <= 1 && !j.badges.has(e.domaine)) {
    badge = e.domaine;
    j.badges.add(badge);
  }
  const tenue = premiere ? q?.tresor?.tenue : undefined;
  if (tenue) j.skins.add(tenue);
  return {
    reussie, points: g.points, bonus: g.bonus, sansFaute, niveau: e.niveau, cristal: premiere && q?.gardien && q.zone !== "village" ? q.zone : undefined,
    ...(badge && { badge, outil: PROFESSEURS.find((p) => p.domaine === badge)!.outil }), ...(tenue && { tenue }),
    plafondAtteint: g.plafondAtteint, etat: etat(),
  };
}
