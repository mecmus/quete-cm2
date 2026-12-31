/** Famille, session, mode parent et enfants. */
import { randomUUID } from "node:crypto";
import type {} from "@fastify/cookie";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ARTICLES, TENUES_DE_DEPART } from "../shared/boutique";
import type { Session } from "../shared/contract";
import { LIMITE_ECRAN_DEFAUT } from "../shared/points";
import { chaine, COOKIE, Erreur, ids, objet, type Contexte, type Enfant, type SessionActive } from "./outils";
import { hacher, limiteur, memeSecret, nouveauJeton, sha256, verifier } from "./securite";

const DUREE_SESSION = 180 * 24 * 3_600_000;
const DUREE_PARENT = 10 * 60_000;
const ENFANTS_MAX = 10;

const identifiant = { ...chaine(32, 3), pattern: "^[\\p{L}\\p{N}._-]+$" };
const motDePasse = chaine(200, 8);
const pin = { type: "string", pattern: "^[0-9]{4,8}$" };

export function gardes({ db, maintenant }: Contexte) {
  const lire = (req: FastifyRequest) => {
    const jeton = req.cookies[COOKIE];
    if (!jeton) return undefined;
    return db.prepare(`SELECT s.jeton, s.famille_id, s.parent_jusqua, f.identifiant FROM sessions s JOIN familles f ON f.id = s.famille_id
      WHERE s.jeton = ? AND s.expire_le > ?`).get(sha256(jeton), maintenant()) as SessionActive | undefined;
  };
  const connecte = async (req: FastifyRequest) => {
    const s = lire(req);
    if (!s) throw new Erreur(401, "Connecte-toi pour continuer.");
    req.compte = s;
  };
  const parent = async (req: FastifyRequest) => {
    await connecte(req);
    if (req.compte.parent_jusqua <= maintenant()) throw new Erreur(403, "Demande à un parent de saisir son code.");
  };
  /** À placer après `connecte` ou `parent`. L'enfant d'une autre famille n'existe pas. */
  const monEnfant = async (req: FastifyRequest) => {
    const e = db.prepare("SELECT * FROM enfants WHERE id = ? AND famille_id = ?").get((req.params as { id: string }).id, req.compte.famille_id) as Enfant | undefined;
    if (!e) throw new Erreur(404, "Ce héros n'existe pas.");
    req.enfant = e;
  };
  return { lire, connecte, parent, monEnfant };
}

export function routesComptes(app: FastifyInstance, ctx: Contexte & { signupCode?: string; cookieSecurise: boolean }) {
  const { db, maintenant, signupCode, cookieSecurise } = ctx;
  const { lire, connecte, parent, monEnfant } = gardes(ctx);
  const essai = limiteur(maintenant);
  const optionsCookie = { path: "/", httpOnly: true, secure: cookieSecurise, sameSite: "strict" } as const;

  const vue = (s?: SessionActive): Session => {
    const creationOuverte = !!signupCode;
    if (!s) return { connecte: false, enfants: [], creationOuverte };
    const enfants = db.prepare("SELECT id, pseudo, skin FROM enfants WHERE famille_id = ? ORDER BY cree_le, rowid").all(s.famille_id)
      .map((e) => ({ ...e }) as Session["enfants"][number]);
    return { connecte: true, login: s.identifiant, ...(s.parent_jusqua > maintenant() && { parentJusqua: s.parent_jusqua }), enfants, creationOuverte };
  };

  const oublier = (req: FastifyRequest) => {
    const jeton = req.cookies[COOKIE];
    if (jeton) db.prepare("DELETE FROM sessions WHERE jeton = ?").run(sha256(jeton));
  };

  const ouvrirSession = (req: FastifyRequest, reply: FastifyReply, familleId: string, login: string): Session => {
    oublier(req);
    db.prepare("DELETE FROM sessions WHERE expire_le <= ?").run(maintenant());
    const jeton = nouveauJeton();
    db.prepare("INSERT INTO sessions (jeton, famille_id, expire_le) VALUES (?, ?, ?)").run(sha256(jeton), familleId, maintenant() + DUREE_SESSION);
    reply.setCookie(COOKIE, jeton, { ...optionsCookie, maxAge: DUREE_SESSION / 1000 });
    return vue({ jeton: sha256(jeton), famille_id: familleId, identifiant: login, parent_jusqua: 0 });
  };

  app.get("/api/session", async (req) => vue(lire(req)));

  app.post<{ Body: { signupCode: string; login: string; password: string; pin: string } }>("/api/family", { schema: { body: objet({ signupCode: chaine(200), login: identifiant, password: motDePasse, pin }) } },
    async (req, reply) => {
      if (!signupCode) throw new Erreur(403, "La création de compte est fermée.");
      const login = req.body.login.toLowerCase();
      essai(`creation:ip:${req.ip}`, `creation:id:${login}`);
      if (!memeSecret(req.body.signupCode, signupCode)) throw new Erreur(403, "Le code d'inscription n'est pas le bon.");
      const [motHache, pinHache] = await Promise.all([hacher(req.body.password), hacher(req.body.pin)]);
      const id = randomUUID();
      const { changes } = db.prepare("INSERT OR IGNORE INTO familles VALUES (?, ?, ?, ?, ?, ?)").run(id, login, motHache, pinHache, LIMITE_ECRAN_DEFAUT, maintenant());
      if (!changes) throw new Erreur(409, "Cet identifiant est déjà pris.");
      return ouvrirSession(req, reply, id, login);
    });

  // Sert à dépenser le même temps quand l'identifiant n'existe pas.
  const leurre = hacher(nouveauJeton());
  app.post<{ Body: { login: string; password: string } }>("/api/login", { schema: { body: objet({ login: chaine(32), password: chaine(200) }) } },
    async (req, reply) => {
      const login = req.body.login.toLowerCase();
      const rembourser = essai(`connexion:ip:${req.ip}`, `connexion:id:${login}`);
      const f = db.prepare("SELECT id, mot_de_passe FROM familles WHERE identifiant = ?").get(login) as { id: string; mot_de_passe: string } | undefined;
      const bon = await verifier(req.body.password, f?.mot_de_passe ?? (await leurre));
      if (!f || !bon) throw new Erreur(401, "Identifiant ou mot de passe incorrect.");
      rembourser();
      return ouvrirSession(req, reply, f.id, login);
    });

  app.post("/api/logout", async (req, reply) => {
    oublier(req);
    reply.clearCookie(COOKIE, optionsCookie);
    return vue();
  });

  app.post<{ Body: { pin: string } }>("/api/parent/unlock", { preHandler: connecte, schema: { body: objet({ pin }) } }, async (req) => {
    const s = req.compte;
    const rembourser = essai(`pin:ip:${req.ip}`, `pin:famille:${s.famille_id}`);
    const { pin: stocke } = db.prepare("SELECT pin FROM familles WHERE id = ?").get(s.famille_id) as { pin: string };
    if (!(await verifier(req.body.pin, stocke))) throw new Erreur(403, "Ce code parent n'est pas le bon.");
    rembourser();
    const jusqua = maintenant() + DUREE_PARENT;
    db.prepare("UPDATE sessions SET parent_jusqua = ? WHERE jeton = ?").run(jusqua, s.jeton);
    return vue({ ...s, parent_jusqua: jusqua });
  });

  app.post("/api/parent/lock", { preHandler: connecte }, async (req) => {
    db.prepare("UPDATE sessions SET parent_jusqua = 0 WHERE jeton = ?").run(req.compte.jeton);
    return vue({ ...req.compte, parent_jusqua: 0 });
  });

  const skins = ARTICLES.filter((a) => a.type === "skin").map((a) => a.sprite);
  app.post<{ Body: { pseudo: string; skin: string } }>("/api/children", { preHandler: parent, schema: { body: objet({ pseudo: chaine(20), skin: { type: "string", enum: skins } }) } },
    async (req) => {
      const pseudo = req.body.pseudo.trim();
      if (!pseudo || /\p{Cc}/u.test(pseudo)) throw new Erreur(400, "Choisis un pseudo.");
      if (!TENUES_DE_DEPART.includes(req.body.skin)) throw new Erreur(400, "Cette tenue n'est pas encore à toi.");
      const { n } = db.prepare("SELECT COUNT(*) AS n FROM enfants WHERE famille_id = ?").get(req.compte.famille_id) as { n: number };
      if (n >= ENFANTS_MAX) throw new Erreur(409, "Cette famille a déjà beaucoup de héros.");
      db.prepare("INSERT INTO enfants (id, famille_id, pseudo, skin, cree_le) VALUES (?, ?, ?, ?, ?)")
        .run(randomUUID(), req.compte.famille_id, pseudo, req.body.skin, maintenant());
      return vue(req.compte);
    });

  app.delete("/api/children/:id", { preHandler: [parent, monEnfant], schema: { params: ids("id") } }, async (req) => {
    db.prepare("DELETE FROM enfants WHERE id = ?").run(req.enfant.id);
    return vue(req.compte);
  });
}
