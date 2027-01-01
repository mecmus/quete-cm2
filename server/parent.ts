/** Espace parent : suivi, validation des bons, réglages, récompenses. */
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Domaine, Matiere, ParentOverview } from "../shared/contract";
import { getCours } from "../shared/generateurs/cours";
import { DOMAINES } from "../shared/professeurs";
import { gardes } from "./comptes";
import { transaction } from "./db";
import { badges, bons, domainesActifs, minutesPrises, mouvement, points } from "./etat";
import { chaine, entier, Erreur, ids, objet, type Contexte } from "./outils";

const NOTIONS_MAX = 5;
const RECOMPENSES_MAX = 30;

export function routesParent(app: FastifyInstance, ctx: Contexte) {
  const { db, maintenant } = ctx;
  const { parent, monEnfant } = gardes(ctx);
  const preHandler = parent;

  const vue = (familleId: string): ParentOverview => {
    const famille = db.prepare("SELECT limite_ecran FROM familles WHERE id = ?").get(familleId) as { limite_ecran: number };
    const enfants = db.prepare("SELECT id, pseudo, skin FROM enfants WHERE famille_id = ? ORDER BY cree_le, rowid").all(familleId) as { id: string; pseudo: string; skin: string }[];
    return {
      limiteEcranMinutes: famille.limite_ecran,
      bons: bons(db, { familleId }),
      recompenses: db.prepare("SELECT id, nom, prix FROM recompenses WHERE famille_id = ? ORDER BY rowid").all(familleId)
        .map((r) => ({ ...r }) as ParentOverview["recompenses"][number]),
      enfants: enfants.map((e) => {
        const p = points(db, e.id);
        const matieres = db.prepare("SELECT matiere, COUNT(*) AS reponses, SUM(juste) AS justes FROM reponses WHERE enfant_id = ? GROUP BY matiere ORDER BY matiere")
          .all(e.id) as { matiere: Matiere; reponses: number; justes: number }[];
        const erreurs = db.prepare(`SELECT cours, COUNT(*) AS erreurs FROM reponses WHERE enfant_id = ? AND juste = 0 AND cours IS NOT NULL
          GROUP BY cours ORDER BY erreurs DESC, cours LIMIT ?`).all(e.id, NOTIONS_MAX) as { cours: string; erreurs: number }[];
        return {
          enfant: { ...e }, points: p.solde, pointsCumules: p.cumules,
          minutesCetteSemaine: minutesPrises(db, e.id, maintenant()),
          domaines: domainesActifs(db, e.id), badges: badges(db, e.id),
          matieres: matieres.map((m) => ({ ...m })),
          notionsARevoir: erreurs.map((n) => ({ cours: n.cours, titre: getCours(n.cours)?.titre ?? n.cours, erreurs: n.erreurs })),
        };
      }),
    };
  };

  app.get("/api/parent/overview", { preHandler }, async (req) => vue(req.compte.famille_id));

  app.post<{ Body: { decision: "valide" | "refuse" }; Params: { id: string } }>("/api/parent/vouchers/:id",
    { preHandler, schema: { params: ids("id"), body: objet({ decision: { type: "string", enum: ["valide", "refuse"] } }) } },
    async (req) => {
      transaction(db, () => {
        const bon = db.prepare(`SELECT b.id, b.enfant_id, b.prix, b.statut FROM bons b JOIN enfants e ON e.id = b.enfant_id
          WHERE b.id = ? AND e.famille_id = ?`).get(req.params.id, req.compte.famille_id) as { id: string; enfant_id: string; prix: number; statut: string } | undefined;
        if (!bon) throw new Erreur(404, "Ce bon n'existe pas.");
        if (bon.statut !== "en_attente") throw new Erreur(409, "Ce bon a déjà été traité.");
        const instant = maintenant();
        db.prepare("UPDATE bons SET statut = ?, decide_le = ? WHERE id = ?").run(req.body.decision, instant, bon.id);
        if (req.body.decision === "refuse") mouvement(db, { enfantId: bon.enfant_id, type: "remboursement", montant: bon.prix, reference: bon.id, instant });
      });
      return vue(req.compte.famille_id);
    });

  app.put<{ Body: { limiteEcranMinutes: number } }>("/api/parent/settings", { preHandler, schema: { body: objet({ limiteEcranMinutes: entier(0, 7 * 24 * 60) }) } },
    async (req) => {
      db.prepare("UPDATE familles SET limite_ecran = ? WHERE id = ?").run(req.body.limiteEcranMinutes, req.compte.famille_id);
      return vue(req.compte.famille_id);
    });

  const domaines = { type: "array", maxItems: DOMAINES.length, uniqueItems: true, items: { type: "string", enum: DOMAINES } };
  app.put<{ Body: { domaines: Domaine[] }; Params: { id: string } }>("/api/parent/children/:id/domaines",
    { preHandler: [parent, monEnfant], schema: { params: ids("id"), body: objet({ domaines }) } },
    async (req) => {
      const actifs = req.body.domaines;
      if (!actifs.length) throw new Erreur(400, "Gardez au moins un domaine.");
      transaction(db, () => {
        db.prepare("DELETE FROM domaines_coupes WHERE enfant_id = ?").run(req.enfant.id);
        const couper = db.prepare("INSERT INTO domaines_coupes VALUES (?, ?)");
        for (const d of DOMAINES) if (!actifs.includes(d)) couper.run(req.enfant.id, d);
      });
      return vue(req.compte.famille_id);
    });

  app.post<{ Body: { nom: string; prix: number } }>("/api/parent/rewards", { preHandler, schema: { body: objet({ nom: chaine(60), prix: entier(1, 100_000) }) } },
    async (req) => {
      const nom = req.body.nom.trim();
      if (!nom) throw new Erreur(400, "Donne un nom à la récompense.");
      const { n } = db.prepare("SELECT COUNT(*) AS n FROM recompenses WHERE famille_id = ?").get(req.compte.famille_id) as { n: number };
      if (n >= RECOMPENSES_MAX) throw new Erreur(409, "Il y a déjà beaucoup de récompenses.");
      db.prepare("INSERT INTO recompenses VALUES (?, ?, ?, ?)").run(`perso-${randomUUID()}`, req.compte.famille_id, nom, req.body.prix);
      return vue(req.compte.famille_id);
    });

  app.delete<{ Params: { id: string } }>("/api/parent/rewards/:id", { preHandler, schema: { params: ids("id") } }, async (req) => {
    const { changes } = db.prepare("DELETE FROM recompenses WHERE id = ? AND famille_id = ?").run(req.params.id, req.compte.famille_id);
    if (!changes) throw new Erreur(404, "Cette récompense n'existe pas.");
    return vue(req.compte.famille_id);
  });
}
