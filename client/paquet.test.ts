// @vitest-environment node
/** Le paquet livré au navigateur ne doit contenir aucune réponse. */
import { resolve } from "node:path";
import { build, type Rolldown } from "vite";
import { describe, expect, it } from "vitest";

describe("paquet du client", () => {
  it("n'embarque ni le moteur, ni les générateurs, ni le contenu, ni le faux serveur", async () => {
    // NODE_ENV vaut « test » sous Vitest : on construit comme en production.
    process.env.NODE_ENV = "production";
    const sortie = (await build({ configFile: resolve("vite.config.ts"), mode: "production", logLevel: "silent", build: { write: false } })) as Rolldown.RolldownOutput;
    const morceaux = sortie.output.filter((o) => o.type === "chunk");
    const modules = morceaux.flatMap((c) => c.moduleIds);
    expect(modules.some((m) => m.endsWith("/client/main.ts"))).toBe(true);
    expect(modules.filter((m) => /\/shared\/(moteur|generateurs|content)|\/e2e\//.test(m))).toEqual([]);
    // Des phrases du contenu et l'accès de test ne doivent pas s'y trouver non plus.
    const code = morceaux.map((c) => c.code).join("\n");
    expect(code).not.toContain("__quete");
    expect(code).not.toContain("__test/reponse");
    expect(code).not.toContain("Remplace par « avait »");
  }, 60_000);
});
