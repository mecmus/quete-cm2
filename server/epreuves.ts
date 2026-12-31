/**
 * Épreuves. `corriger` est une fonction, donc impossible à enregistrer : la base ne garde que la graine du hasard,
 * et la série est régénérée à l'identique à chaque réponse (ce qui survit à un redémarrage). Une empreinte détecte
 * le cas où une mise à jour du moteur ou du contenu aurait changé la série : l'épreuve est alors à recommencer.
 */
import { randomInt, randomUUID } from "node:crypto";
import type { Answer, AnswerResult, Challenge, Difficulte, Matiere, Quest, Zone } from "../shared/contract";
import { fiche, genererSerie, type Question, type Sujet } from "../shared/moteur";
import { coeurs, gainEpreuve, pointsReponse } from "../shared/points";
import { QUETES, QUETES_SOURCES } from "../shared/quetes";
import { transaction } from "./db";
import { etatDeJeu, mouvement, reduitAujourdhui, reussites } from "./etat";
import { Erreur, type Contexte, type Enfant } from "./outils";
import { sha256 } from "./securite";

const DUREE_EPREUVE = 2 * 3_600_000;
const QUESTIONS_ENTRAINEMENT = 3;
const DIFFICULTE_ENTRAINEMENT: Difficulte = 2;

export type Epreuve = {
  id: string; enfant_id: string; quete_id: string | null; zone: Zone; graine: number; empreinte: string;
  /** JSON : numéros des questions de la série, dans l'ordre posé ; les ratées sont rajoutées à la fin. */
  file: string; position: number; coeurs: number; points: number; erreurs: number; finie: number; expire_le: number;
};

/** Générateur mulberry32 : la même graine redonne la même suite. */
function hasard(graine: number) {
  return () => {
    graine = (graine + 0x6d2b79f5) | 0;
    let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const quete = (id: string) => QUETES.find((q) => q.id === id);

/** Les sujets d'un entraînement : ceux des quêtes de la région, ou des quatre régions pour le village. */
function sujetsDe(zone: Zone): Sujet[] {
  const quetes = QUETES.filter((q) => (zone === "village" ? q.zone !== "village" : q.zone === zone));
  return [...new Set(quetes.flatMap((q) => QUETES_SOURCES[q.id].sujets))];
}

export function serie({ quete_id, zone, graine }: Pick<Epreuve, "quete_id" | "zone" | "graine">): Question[] {
  if (quete_id === null)
    return genererSerie({ sujets: sujetsDe(zone), difficulte: DIFFICULTE_ENTRAINEMENT, n: QUESTIONS_ENTRAINEMENT, rng: hasard(graine) });
  const q = quete(quete_id);
  if (!q) return [];
  return genererSerie({ ...QUETES_SOURCES[q.id], difficulte: q.difficulte, n: q.nbQuestions, rng: hasard(graine) });
}

const empreinte = (questions: Question[]) => sha256(JSON.stringify(questions.map((q) => [q.publique, q.reponse])));

const MATIERES: Record<string, Matiere> = {
  conjugaison: "francais", orthographe: "francais", grammaire: "francais",
  calcul: "maths", geometrie: "maths", mesures: "maths", fractions: "maths",
  histoire: "histoire", anglais: "anglais",
};

export function commencer({ db, maintenant }: Contexte, enfant: Enfant, demande: { questId: string } | { training: Zone }): Challenge {
  let q: Quest | undefined;
  if ("questId" in demande) {
    q = quete(demande.questId);
    if (!q) throw new Erreur(404, "Cette quête n'existe pas.");
    const faites = reussites(db, enfant.id);
    if (!q.prerequis.every((id) => faites.has(id))) throw new Erreur(403, "Cette quête est encore fermée.");
  }
  const zone = q?.zone ?? (demande as { training: Zone }).training;
  const source = { quete_id: q?.id ?? null, zone, graine: randomInt(2 ** 31) };
  const questions = serie(source);
  const id = randomUUID(), vies = coeurs(!!q?.gardien);
  transaction(db, () => {
    // Une seule épreuve par enfant : la nouvelle remplace la précédente.
    db.prepare("DELETE FROM epreuves WHERE enfant_id = ?").run(enfant.id);
    db.prepare("INSERT INTO epreuves VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 0, 0, 0, ?)").run(
      id, enfant.id, source.quete_id, zone, source.graine, empreinte(questions),
      JSON.stringify(questions.map((_, i) => i)), vies, maintenant() + DUREE_EPREUVE);
  });
  return {
    id, mode: q?.mode ?? "duel", zone, ...(q && { questId: q.id }),
    coeurs: vies, total: questions.length, index: 0, question: questions[0].publique,
  };
}

export function repondre(ctx: Contexte, enfant: Enfant, epreuveId: string, index: number, reponse: Answer): AnswerResult {
  const { db, maintenant } = ctx;
  return transaction(db, () => {
    const e = db.prepare("SELECT * FROM epreuves WHERE id = ? AND enfant_id = ?").get(epreuveId, enfant.id) as Epreuve | undefined;
    if (!e) throw new Erreur(404, "Cette épreuve n'existe plus.");
    if (e.finie || index !== e.position) throw new Erreur(409, "Tu as déjà répondu à cette question.");
    const instant = maintenant();
    if (e.expire_le <= instant) throw new Erreur(410, "Cette épreuve a duré trop longtemps. Recommence-la !");
    const questions = serie(e);
    if (empreinte(questions) !== e.empreinte) throw new Erreur(410, "Le jeu a été mis à jour. Recommence cette épreuve !");

    const file = JSON.parse(e.file) as number[];
    const numero = file[index], question = questions[numero];
    const reprise = file.indexOf(numero) < index;
    const correct = question.corriger(reponse);
    let { coeurs: vies, points, erreurs } = e;
    if (correct) points += pointsReponse(question.publique.difficulte, reprise);
    else {
      vies--;
      erreurs++;
      if (!reprise) file.push(numero);
    }
    const suivant = index + 1;
    const finie = vies === 0 || suivant >= file.length;
    db.prepare("UPDATE epreuves SET file = ?, position = ?, coeurs = ?, points = ?, erreurs = ?, finie = ? WHERE id = ?")
      .run(JSON.stringify(file), suivant, vies, points, erreurs, Number(finie), e.id);
    const matiere = MATIERES[question.cours?.split("/")[0] ?? ""];
    if (matiere)
      db.prepare("INSERT INTO reponses VALUES (?, ?, ?, ?, ?)").run(enfant.id, matiere, question.cours!, Number(correct), instant);

    const aide = !correct && question.cours ? fiche(question.cours) : undefined;
    return {
      correct, solution: question.solution, explication: question.explication, ...(aide && { fiche: aide }), coeurs: vies,
      ...(finie
        ? { fin: terminer(ctx, enfant, e, { points, erreurs, reussie: vies > 0 }) }
        : { suivante: { index: suivant, total: file.length, question: questions[file[suivant]].publique } }),
    };
  });
}

/** Crédite les points d'une épreuve terminée. Appelé dans la transaction qui la marque finie, donc une seule fois. */
function terminer(ctx: Contexte, enfant: Enfant, e: Epreuve, score: { points: number; erreurs: number; reussie: boolean }): NonNullable<AnswerResult["fin"]> {
  const { db, maintenant } = ctx;
  const instant = maintenant();
  const q = e.quete_id === null ? undefined : quete(e.quete_id);
  const premiereReussite = !!q && score.reussie && !reussites(db, enfant.id).has(q.id);
  const sansFaute = score.reussie && score.erreurs === 0;
  const gain = gainEpreuve({
    pointsReponses: score.points, difficulte: q?.difficulte ?? DIFFICULTE_ENTRAINEMENT, premiereReussite, sansFaute,
    dejaReduitAujourdhui: reduitAujourdhui(db, enfant.id, instant),
  });
  if (gain.points + gain.bonus > 0)
    mouvement(db, { enfantId: enfant.id, type: "gain", montant: gain.points + gain.bonus, reference: e.id, instant, reduit: gain.reduit });
  if (q && score.reussie)
    db.prepare("INSERT INTO reussites VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET sans_faute = MAX(sans_faute, excluded.sans_faute)")
      .run(enfant.id, q.id, Number(sansFaute));
  const cristal = premiereReussite && q.gardien && q.zone !== "village" ? q.zone : undefined;
  return {
    reussie: score.reussie, points: gain.points, bonus: gain.bonus, sansFaute, ...(cristal && { cristal }),
    plafondAtteint: gain.plafondAtteint, etat: etatDeJeu(ctx, enfant.id),
  };
}
