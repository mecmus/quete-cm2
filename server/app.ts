import { existsSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import fastifyCookie from "@fastify/cookie";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyError } from "fastify";
import { routesComptes } from "./comptes";
import { ouvrirBase } from "./db";
import { routesJeu } from "./jeu";
import { Erreur } from "./outils";
import { routesParent } from "./parent";

const EN_TETES = {
  "content-security-policy": "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

/** Vite suffixe d'une empreinte les fichiers qu'il produit à la racine de assets/ ; eux seuls sont immuables. */
const aEmpreinte = (chemin: string) => basename(dirname(chemin)) === "assets" && /-[\w-]{8}\.\w+$/.test(chemin);

export async function creerServeur({
  dataDir = process.env.DATA_DIR || "./data",
  clientDir = resolve("dist/client"),
  signupCode = process.env.SIGNUP_CODE,
  cookieSecurise = process.env.NODE_ENV !== "development",
  maintenant = Date.now,
  logger = false,
} = {}) {
  // Seuls les relais du réseau privé (l'ingress) sont crus : l'adresse retenue est la première adresse publique en partant
  // de la fin de X-Forwarded-For, pas celle que le client prétend avoir.
  const app = Fastify({
    logger, trustProxy: "loopback, linklocal, uniquelocal", bodyLimit: 32 * 1024,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false, allowUnionTypes: true } },
  });
  const db = ouvrirBase(dataDir);
  const ctx = { db, maintenant };
  app.addHook("onClose", async () => db.close());
  app.decorateRequest("compte");
  app.decorateRequest("enfant");

  // Un corps JSON vide vaut « pas de corps » (DELETE ou déconnexion envoyés avec Content-Type).
  const lireJson = app.getDefaultJsonParser("error", "error");
  app.removeContentTypeParser("application/json");
  app.addContentTypeParser("application/json", { parseAs: "string" }, (req, corps, fini) =>
    corps ? lireJson(req, corps as string, fini) : fini(null, undefined));

  app.addHook("onRequest", async (req, reply) => {
    reply.headers(EN_TETES);
    if (req.url.startsWith("/api/")) reply.header("cache-control", "no-store");
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers["x-requested-with"] !== "quete")
      throw new Erreur(403, "Demande refusée.");
  });

  app.setErrorHandler<FastifyError>((e, req, reply) => {
    if (e instanceof Erreur) return reply.code(e.statusCode).send({ error: e.message });
    const code = e.validation ? 400 : (e.statusCode ?? 500);
    if (code >= 500) req.log.error(e);
    const message = code === 413 ? "La demande est trop grosse." : code < 500 ? "Demande invalide." : "Oups, le serveur a un souci. Réessaie dans un instant.";
    return reply.code(code).send({ error: message });
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: "Page introuvable." }));

  await app.register(fastifyCookie);
  routesComptes(app, { ...ctx, signupCode, cookieSecurise });
  routesJeu(app, ctx);
  routesParent(app, ctx);

  app.get("/healthz", async (_req, reply) => {
    try {
      db.prepare("SELECT COUNT(*) FROM familles").get();
      return { ok: true };
    } catch {
      return reply.code(503).send({ error: "Base indisponible." });
    }
  });

  if (existsSync(clientDir))
    await app.register(fastifyStatic, {
      root: clientDir,
      cacheControl: false,
      setHeaders: (reply, chemin) => void reply.header("cache-control", aEmpreinte(chemin) ? "public, max-age=31536000, immutable" : "no-cache"),
    });
  return app;
}
