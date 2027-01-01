/**
 * Épreuves. `corriger` est une fonction, donc impossible à enregistrer : la base garde la graine du hasard et tout ce
 * qui a été choisi au départ (sujets, formats, niveau, nombre de questions), et la série est régénérée à l'identique à
 * chaque réponse : cela survit à un redémarrage et à un changement de réglage. Une empreinte détecte le cas où une mise
 * à jour du moteur ou du contenu aurait changé la série : l'épreuve est alors à recommencer.
 */
import { randomInt, randomUUID } from "node:crypto";
import type { Answer, AnswerResult, Challenge, Difficulte, Domaine, Matiere, Quest, Zone } from "../shared/contract";
import { SUJETS_DOMAINE } from "../shared/domaines";
import { fiche, genererExamen, genererSerie, type Format, type Question, type Sujet } from "../shared/moteur";
import { coeurs, gainEpreuve, pointsReponse } from "../shared/points";
import { PROFESSEURS } from "../shared/professeurs";
import { formatsQuete, QUETES } from "../shared/quetes";
import { statuts, sujetsEntrainement, tirage } from "../shared/regles";
import { transaction } from "./db";
import { badges, domainesActifs, etatDeJeu, mouvement, outilsDe, reduitAujourdhui, reussites } from "./etat";
import { Erreur, type Contexte, type Enfant } from "./outils";
import { sha256 } from "./securite";

const DUREE_EPREUVE = 2 * 3_600_000;
const QUESTIONS_ENTRAINEMENT = 3;
const QUESTIONS_EXAMEN = 8;
const ERREURS_POUR_LE_BADGE = 1;
const NIVEAU_ENTRAINEMENT: Difficulte = 2;
/** Celui du bonus et de la réussite ; les questions, elles, vont de ★ à ★★ (`genererExamen`). */
const NIVEAU_EXAMEN: Difficulte = 2;

export type Epreuve = {
  id: string; enfant_id: string; quete_id: string | null; zone: Zone; graine: number; empreinte: string;
  /** JSON : numéros des questions de la série, dans l'ordre posé ; les ratées sont rajoutées à la fin. */
  file: string; position: number; coeurs: number; points: number; erreurs: number; finie: number; expire_le: number;
  /** Figés au départ. `sujets` et `formats` en JSON ; formats nul : les formats habituels du niveau. */
  niveau: Difficulte; sujets: string | null; formats: string | null; nb: number; coeurs_max: number;
  /** Rempli pour un examen. */
  domaine: Domaine | null;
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

type Source = Pick<Epreuve, "sujets" | "formats" | "niveau" | "nb" | "graine"> & Partial<Pick<Epreuve, "domaine">>;

/** Un domaine désigne un examen : sa composition (★ puis ★★) remplace le niveau et le nombre de l'épreuve. */
export function serie({ sujets, formats, niveau, nb, graine, domaine }: Source): Question[] {
  const liste = JSON.parse(sujets!) as Sujet[], rng = hasard(graine);
  if (domaine) return genererExamen(liste, rng);
  return genererSerie({ sujets: liste, formats: formats ? (JSON.parse(formats) as Format[]) : undefined, difficulte: niveau, n: nb, rng });
}

const empreinte = (questions: Question[]) => sha256(JSON.stringify(questions.map((q) => [q.publique, q.reponse])));

const MATIERES: Record<string, Matiere> = {
  conjugaison: "francais", orthographe: "francais", grammaire: "francais",
  calcul: "maths", geometrie: "maths", mesures: "maths", fractions: "maths",
  histoire: "histoire", anglais: "anglais",
};

export type Demande = { questId: string; niveau?: Difficulte } | { training: Zone } | { examen: Domaine };

type Preparation = { q?: Quest; domaine?: Domaine; zone: Zone; sujets: Sujet[]; formats?: Format[]; niveau: Difficulte; nb: number; vies: number };

/** Ce qu'une demande fige dans l'épreuve, après vérification des droits. */
function preparer(db: Contexte["db"], enfant: Enfant, demande: Demande): Preparation {
  const actifs = domainesActifs(db, enfant.id), outils = outilsDe(badges(db, enfant.id)), amulette = outils.includes("amulette");
  if ("training" in demande)
    return { zone: demande.training, sujets: sujetsEntrainement(demande.training, actifs), niveau: NIVEAU_ENTRAINEMENT, nb: QUESTIONS_ENTRAINEMENT, vies: coeurs(false) };
  if ("examen" in demande) {
    const domaine = demande.examen;
    if (!actifs.includes(domaine)) throw new Erreur(403, "Cet examen n'est pas à ton programme.");
    const { zone } = PROFESSEURS.find((p) => p.domaine === domaine)!;
    return { zone, domaine, sujets: SUJETS_DOMAINE[domaine], niveau: NIVEAU_EXAMEN, nb: QUESTIONS_EXAMEN, vies: coeurs(false, amulette) };
  }
  const q = quete(demande.questId);
  if (!q) throw new Erreur(404, "Cette quête n'existe pas.");
  const statut = statuts(reussites(db, enfant.id), actifs, outils).get(q.id);
  if (statut === "hors_programme") throw new Erreur(403, "Cette quête n'est pas à ton programme.");
  if (q.tresor && !outils.includes(q.tresor.outil)) throw new Erreur(403, "Il te manque l'outil pour arriver jusqu'ici.");
  if (statut === "verrouillee") throw new Erreur(403, "Cette quête est encore fermée.");
  const niveau = demande.niveau ?? q.niveaux[0];
  if (!q.niveaux.includes(niveau)) throw new Erreur(400, "Ce niveau n'existe pas pour cette quête.");
  return { q, zone: q.zone, sujets: tirage(q, actifs), formats: formatsQuete(q.id, niveau), niveau, nb: q.nbQuestions, vies: coeurs(!!q.gardien, amulette) };
}

export function commencer({ db, maintenant }: Contexte, enfant: Enfant, demande: Demande): Challenge {
  const p = preparer(db, enfant, demande);
  const source = { sujets: JSON.stringify(p.sujets), formats: p.formats ? JSON.stringify(p.formats) : null, niveau: p.niveau, nb: p.nb, graine: randomInt(2 ** 31), domaine: p.domaine ?? null };
  const questions = serie(source);
  const id = randomUUID();
  transaction(db, () => {
    // Une seule épreuve par enfant : la nouvelle remplace la précédente.
    db.prepare("DELETE FROM epreuves WHERE enfant_id = ?").run(enfant.id);
    db.prepare(`INSERT INTO epreuves (id, enfant_id, quete_id, zone, graine, empreinte, file, position, coeurs, points, erreurs, finie, expire_le,
      niveau, sujets, formats, nb, coeurs_max, domaine) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 0, 0, 0, ?, ?, ?, ?, ?, ?, ?)`).run(
      id, enfant.id, p.q?.id ?? null, p.zone, source.graine, empreinte(questions), JSON.stringify(questions.map((_, i) => i)), p.vies,
      maintenant() + DUREE_EPREUVE, p.niveau, source.sujets, source.formats, p.nb, p.vies, source.domaine);
  });
  return {
    id, mode: p.q?.mode ?? "duel", zone: p.zone, ...(p.q && { questId: p.q.id }), ...(p.domaine && { domaine: p.domaine }),
    niveau: p.niveau, coeurs: p.vies, coeursMax: p.vies, total: questions.length, index: 0, question: questions[0].publique,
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
    const questions = e.sujets === null ? [] : serie(e);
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
  /** Ce qui se « réussit » : une quête ou un examen, pas un entraînement. */
  const cle = q?.id ?? (e.domaine && `examen-${e.domaine}`);
  const avant = cle ? reussites(db, enfant.id).get(cle) : undefined;
  const acquis = cle ? { ...avant, badge: !!e.domaine && badges(db, enfant.id).includes(e.domaine) } : undefined;
  const sansFaute = score.reussie && score.erreurs === 0;
  const gain = gainEpreuve({
    pointsReponses: score.points, niveau: e.niveau, reussie: score.reussie, acquis, sansFaute,
    dejaReduitAujourdhui: reduitAujourdhui(db, enfant.id, instant),
  });
  const premiere = gain.tarif === "plein" && !avant;
  if (gain.points + gain.bonus > 0)
    mouvement(db, { enfantId: enfant.id, type: "gain", montant: gain.points + gain.bonus, reference: e.id, instant, reduit: gain.reduit });
  if (cle && score.reussie) {
    db.prepare(`INSERT INTO reussites (enfant_id, quete_id, sans_faute, niveau) VALUES (?, ?, ?, ?)
      ON CONFLICT DO UPDATE SET sans_faute = MAX(sans_faute, excluded.sans_faute), niveau = MAX(niveau, excluded.niveau)`)
      .run(enfant.id, cle, Number(sansFaute), e.niveau);
    db.prepare(`INSERT INTO reussites_niveaux (enfant_id, quete_id, niveau, nombre, sans_faute) VALUES (?, ?, ?, 1, ?)
      ON CONFLICT DO UPDATE SET nombre = nombre + 1, sans_faute = MAX(sans_faute, excluded.sans_faute)`)
      .run(enfant.id, cle, e.niveau, Number(sansFaute));
  }

  let badge: Domaine | undefined;
  if (e.domaine && score.reussie && score.erreurs <= ERREURS_POUR_LE_BADGE) {
    const { changes } = db.prepare("INSERT OR IGNORE INTO badges VALUES (?, ?, ?)").run(enfant.id, e.domaine, instant);
    if (changes) badge = e.domaine;
  }
  const tenue = premiere ? q?.tresor?.tenue : undefined;
  if (tenue) db.prepare("INSERT OR IGNORE INTO possessions VALUES (?, ?)").run(enfant.id, `skin-${tenue}`);
  const cristal = premiere && q?.gardien && q.zone !== "village" ? q.zone : undefined;
  return {
    reussie: score.reussie, points: gain.points, bonus: gain.bonus, sansFaute, niveau: e.niveau, ...(cristal && { cristal }),
    ...(badge && { badge, outil: outilsDe([badge])[0] }), ...(tenue && { tenue }),
    plafondAtteint: gain.plafondAtteint, etat: etatDeJeu(ctx, enfant.id),
  };
}
