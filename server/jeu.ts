/** Routes de l'enfant : état, position, épreuves, boutique. */
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { ARTICLES, TENUES_DE_DEPART, TENUES_EXCLUSIVES, type Article } from "../shared/boutique";
import type { Answer, Domaine, Equipement, FicheLecon, Position, ShopItem, Zone } from "../shared/contract";
import { DOMAINES } from "../shared/professeurs";
import { gardes } from "./comptes";
import { transaction } from "./db";
import { commencer, repondre, type Demande } from "./epreuves";
import { etatDeJeu, minutesPrises, mouvement, points, possessions } from "./etat";
import { lecon } from "./lecons";
import { chaine, entier, Erreur, ids, objet, type Contexte, type Enfant } from "./outils";

/** Carte de 96 x 72 tuiles de 16 px ; la position est en pixels. */
const CARTE = { largeur: 96 * 16, hauteur: 72 * 16 };
const ZONES: Zone[] = ["village", "foret", "montagne", "ruines", "port"];
const REPONSE = {
  anyOf: [
    chaine(200, 0),
    { type: "array", maxItems: 200, items: { type: "integer", minimum: 0, maximum: 1000 } },
    { type: "array", maxItems: 200, items: { type: "string", maxLength: 200 } },
  ],
};

export function routesJeu(app: FastifyInstance, ctx: Contexte) {
  const { db, maintenant } = ctx;
  const { connecte, monEnfant } = gardes(ctx);
  const preHandler = [connecte, monEnfant];
  const params = ids("id");

  app.get("/api/children/:id/state", { preHandler, schema: { params } }, async (req) => etatDeJeu(ctx, req.enfant.id));

  const position = objet({ x: { type: "number", minimum: 0, maximum: CARTE.largeur }, y: { type: "number", minimum: 0, maximum: CARTE.hauteur } });
  app.put<{ Body: Position; Params: { id: string } }>("/api/children/:id/position", { preHandler, schema: { params, body: position } }, async (req, reply) => {
    db.prepare("UPDATE enfants SET x = ?, y = ? WHERE id = ?").run(req.body.x, req.body.y, req.enfant.id);
    return reply.code(204).send();
  });

  const demande = {
    anyOf: [
      objet({ questId: chaine(64), niveau: entier(1, 3) }, ["questId"]),
      objet({ training: { type: "string", enum: ZONES } }),
      objet({ examen: { type: "string", enum: DOMAINES } }),
    ],
  };
  app.post<{ Body: Demande; Params: { id: string } }>("/api/children/:id/challenges", { preHandler, schema: { params, body: demande } },
    async (req) => commencer(ctx, req.enfant, req.body));

  app.get<{ Params: { id: string; domaine: Domaine } }>("/api/children/:id/lecons/:domaine", { preHandler, schema: { params: ids("id", "domaine") } },
    async (req): Promise<FicheLecon[]> => {
      if (!DOMAINES.includes(req.params.domaine)) throw new Erreur(404, "Ce professeur n'existe pas.");
      return lecon(req.params.domaine);
    });

  app.post<{ Body: { index: number; answer: Answer }; Params: { id: string; cid: string } }>("/api/children/:id/challenges/:cid/answer",
    { preHandler, schema: { params: ids("id", "cid"), body: objet({ index: entier(0, 1000), answer: REPONSE }) } },
    async (req) =>
      repondre(ctx, req.enfant, req.params.cid, req.body.index, req.body.answer));

  /** Le catalogue commun et les récompenses créées par les parents de cette famille. */
  const catalogue = (familleId: string): Article[] => [
    ...ARTICLES,
    ...(db.prepare("SELECT id, nom, prix FROM recompenses WHERE famille_id = ? ORDER BY rowid").all(familleId) as { id: string; nom: string; prix: number }[])
      .map((r): Article => ({ id: r.id, type: "perso", nom: r.nom, prix: r.prix })),
  ];
  const possede = (a: Article, miens: Set<string>) => miens.has(a.id) || (a.type === "skin" && TENUES_DE_DEPART.includes(a.sprite!));

  app.get("/api/children/:id/shop", { preHandler, schema: { params } }, async (req): Promise<ShopItem[]> => {
    const miens = possessions(db, req.enfant.id);
    // Une tenue de trésor n'apparaît qu'une fois gagnée, pour pouvoir la porter.
    return [...catalogue(req.compte.famille_id), ...TENUES_EXCLUSIVES.filter((a) => miens.has(a.id))]
      .map((a) => ({ ...a, possede: possede(a, miens) }));
  });

  function acheter(enfant: Enfant, a: Article) {
    const instant = maintenant(), durable = a.type === "skin" || a.type === "compagnon";
    if (durable && possede(a, possessions(db, enfant.id))) throw new Erreur(409, "Tu l'as déjà !");
    if (a.minutes) {
      const { limite_ecran: limite } = db.prepare("SELECT limite_ecran FROM familles WHERE id = ?").get(enfant.famille_id) as { limite_ecran: number };
      if (minutesPrises(db, enfant.id, instant) + a.minutes > limite)
        throw new Erreur(409, "Tu as atteint ton temps d'écran pour cette semaine.");
    }
    if (points(db, enfant.id).solde < a.prix) throw new Erreur(409, "Il te manque des points.");
    const reference = randomUUID();
    mouvement(db, { enfantId: enfant.id, type: "achat", montant: -a.prix, reference, instant });
    if (durable) db.prepare("INSERT INTO possessions VALUES (?, ?)").run(enfant.id, a.id);
    else db.prepare("INSERT INTO bons VALUES (?, ?, ?, ?, ?, 'en_attente', ?, NULL)").run(reference, enfant.id, a.nom, a.minutes ?? null, a.prix, instant);
  }

  app.post<{ Body: { itemId: string }; Params: { id: string } }>("/api/children/:id/buy", { preHandler, schema: { params, body: objet({ itemId: chaine(64) }) } }, async (req) => {
    const article = catalogue(req.compte.famille_id).find((a) => a.id === req.body.itemId);
    if (!article) throw new Erreur(404, "Cet article n'existe pas.");
    transaction(db, () => acheter(req.enfant, article));
    return etatDeJeu(ctx, req.enfant.id);
  });

  // `compagnon` vide ou null : le héros repart seul.
  const tenue = { ...objet({ skin: chaine(32), compagnon: { type: ["string", "null"], maxLength: 32 } }, []), minProperties: 1 };
  app.post<{ Body: Equipement; Params: { id: string } }>("/api/children/:id/equip", { preHandler, schema: { params, body: tenue } },
    async (req) => {
      const { skin, compagnon } = req.body, miens = possessions(db, req.enfant.id);
      const aMoi = (type: string, sprite: string) => [...ARTICLES, ...TENUES_EXCLUSIVES].some((a) => a.id === `${type}-${sprite}` && possede(a, miens));
      if ((skin !== undefined && !aMoi("skin", skin)) || (compagnon && !aMoi("compagnon", compagnon)))
        throw new Erreur(403, "Tu ne l'as pas encore.");
      if (skin !== undefined) db.prepare("UPDATE enfants SET skin = ? WHERE id = ?").run(skin, req.enfant.id);
      if (compagnon !== undefined) db.prepare("UPDATE enfants SET compagnon = ? WHERE id = ?").run(compagnon || null, req.enfant.id);
      return etatDeJeu(ctx, req.enfant.id);
    });
}
