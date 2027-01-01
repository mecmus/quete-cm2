/** Lecture de l'état d'un enfant : points (toujours calculés depuis le registre), quêtes, possessions, bons. */
import type { DatabaseSync } from "node:sqlite";
import { TENUES_DE_DEPART } from "../shared/boutique";
import type { Difficulte, Domaine, GameState, Outil, Voucher, Zone } from "../shared/contract";
import { debutSemaineParis, estMaitrise, gainMaximum, jourParis, minutesCetteSemaine, type Reussite, reductibleRestant } from "../shared/points";
import { DOMAINES, PROFESSEURS } from "../shared/professeurs";
import { QUETES } from "../shared/quetes";
import { statuts } from "../shared/regles";
import type { Contexte, Enfant } from "./outils";

export function points(db: DatabaseSync, enfantId: string) {
  return db.prepare(`SELECT COALESCE(SUM(montant), 0) AS solde, COALESCE(SUM(montant) FILTER (WHERE type = 'gain'), 0) AS cumules
    FROM mouvements WHERE enfant_id = ?`).get(enfantId) as { solde: number; cumules: number };
}

export function reduitAujourdhui(db: DatabaseSync, enfantId: string, instant: number): number {
  return (db.prepare("SELECT COALESCE(SUM(reduit), 0) AS n FROM mouvements WHERE enfant_id = ? AND jour = ?").get(enfantId, jourParis(instant)) as { n: number }).n;
}

export function mouvement(db: DatabaseSync, m: { enfantId: string; type: "gain" | "achat" | "remboursement"; montant: number; reference: string; instant: number; reduit?: number }) {
  db.prepare("INSERT INTO mouvements (enfant_id, type, montant, reference, jour, reduit, cree_le) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(m.enfantId, m.type, m.montant, m.reference, jourParis(m.instant), m.reduit ?? 0, m.instant);
}

/** Les bons d'un enfant ou d'une famille : tous ceux en attente, puis les 50 derniers décidés. */
export function bons(db: DatabaseSync, filtre: { enfantId: string } | { familleId: string }): Voucher[] {
  const [colonne, valeur] = "enfantId" in filtre ? ["b.enfant_id", filtre.enfantId] : ["e.famille_id", filtre.familleId];
  const requete = (condition: string, limite: number) => db.prepare(`SELECT b.id, b.enfant_id AS enfantId, e.pseudo, b.nom, b.minutes, b.prix, b.statut,
    b.cree_le AS creeLe, b.decide_le AS decideLe FROM bons b JOIN enfants e ON e.id = b.enfant_id
    WHERE ${colonne} = ? AND ${condition} ORDER BY b.cree_le DESC LIMIT ?`).all(valeur, limite);
  return [...requete("b.statut = 'en_attente'", -1), ...requete("b.statut <> 'en_attente'", 50)]
    .map((b) => Object.fromEntries(Object.entries(b).filter(([, v]) => v !== null)) as Voucher);
}

/** Toutes les minutes de la semaine, sans la limite d'affichage de `bons`. */
export function minutesPrises(db: DatabaseSync, enfantId: string, instant: number): number {
  const lignes = db.prepare("SELECT minutes, statut, cree_le AS creeLe FROM bons WHERE enfant_id = ? AND cree_le >= ?")
    .all(enfantId, debutSemaineParis(instant)) as Pick<Voucher, "minutes" | "statut" | "creeLe">[];
  return minutesCetteSemaine(lignes, instant);
}

/** Quêtes et examens (« examen-<domaine> ») réussis : le meilleur niveau et le détail par niveau. */
export function reussites(db: DatabaseSync, enfantId: string): Map<string, Reussite> {
  const lignes = db.prepare(`SELECT r.quete_id, r.sans_faute, r.niveau, n.niveau AS joue, n.nombre, n.sans_faute AS parfait
    FROM reussites r LEFT JOIN reussites_niveaux n USING (enfant_id, quete_id) WHERE r.enfant_id = ?`).all(enfantId) as
    { quete_id: string; sans_faute: number; niveau: Difficulte; joue: Difficulte | null; nombre: number; parfait: number }[];
  const faites = new Map<string, Reussite>();
  for (const l of lignes) {
    const fait = faites.get(l.quete_id) ?? { sansFaute: !!l.sans_faute, niveau: l.niveau, niveaux: {} };
    if (l.joue !== null) fait.niveaux[l.joue] = { reussites: l.nombre, sansFaute: !!l.parfait };
    faites.set(l.quete_id, fait);
  }
  return faites;
}

export function domainesActifs(db: DatabaseSync, enfantId: string): Domaine[] {
  const coupes = new Set(db.prepare("SELECT domaine FROM domaines_coupes WHERE enfant_id = ?").all(enfantId).map((l) => l.domaine));
  return DOMAINES.filter((d) => !coupes.has(d));
}

export function badges(db: DatabaseSync, enfantId: string): Domaine[] {
  const miens = new Set(db.prepare("SELECT domaine FROM badges WHERE enfant_id = ?").all(enfantId).map((l) => l.domaine));
  return DOMAINES.filter((d) => miens.has(d));
}

/** Un outil par badge. */
export const outilsDe = (miens: Domaine[]): Outil[] => PROFESSEURS.filter((p) => miens.includes(p.domaine)).map((p) => p.outil);

export function possessions(db: DatabaseSync, enfantId: string): Set<string> {
  return new Set((db.prepare("SELECT article FROM possessions WHERE enfant_id = ?").all(enfantId) as { article: string }[]).map((l) => l.article));
}

export function etatDeJeu({ db, maintenant }: Contexte, enfantId: string): GameState {
  const e = db.prepare("SELECT * FROM enfants WHERE id = ?").get(enfantId) as Enfant;
  const faites = reussites(db, enfantId), miens = [...possessions(db, enfantId)], p = points(db, enfantId);
  const acquis = badges(db, enfantId), outils = outilsDe(acquis), actifs = domainesActifs(db, enfantId);
  const ouvertes = statuts(faites, actifs, outils), reduit = reduitAujourdhui(db, enfantId, maintenant());
  const sprites = (type: string) => miens.filter((a) => a.startsWith(`${type}-`)).map((a) => a.slice(type.length + 1));
  return {
    enfant: { id: e.id, pseudo: e.pseudo, skin: e.skin },
    points: p.solde,
    pointsCumules: p.cumules,
    reductibleRestantAujourdhui: reductibleRestant(reduit),
    quetes: QUETES.map((q) => {
      const fait = faites.get(q.id);
      return {
        id: q.id, statut: ouvertes.get(q.id)!, sansFaute: fait?.sansFaute ?? false, ...(fait && { niveau: fait.niveau }),
        gains: q.niveaux.map((niveau) => ({ niveau, max: gainMaximum(q.nbQuestions, niveau, fait, reduit), maitrise: !!fait && estMaitrise(niveau, fait) })),
      };
    }),
    badges: acquis, outils, domaines: actifs,
    cristaux: QUETES.filter((q) => q.gardien && q.zone !== "village" && faites.has(q.id)).map((q): Zone => q.zone),
    skins: [...TENUES_DE_DEPART, ...sprites("skin")],
    compagnons: sprites("compagnon"),
    ...(e.compagnon && { compagnon: e.compagnon }),
    ...(e.x !== null && e.y !== null && { position: { x: e.x, y: e.y } }),
    bons: bons(db, { enfantId }),
  };
}
