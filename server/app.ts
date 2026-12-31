import { existsSync } from "node:fs";
import { resolve } from "node:path";
import fastifyStatic from "@fastify/static";
import Fastify from "fastify";

/** Serveur minimal ; l'API, la base et la sécurité de docs/ARCHITECTURE.md viennent ensuite. */
export async function creerServeur({ clientDir = resolve("dist/client"), logger = false } = {}) {
  const app = Fastify({ logger, trustProxy: true, bodyLimit: 32 * 1024 });
  app.get("/healthz", async () => ({ ok: true }));
  if (existsSync(clientDir)) await app.register(fastifyStatic, { root: clientDir });
  return app;
}
