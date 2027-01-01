/** Parcours avec le vrai serveur compilé (`npm run e2e:reel`), sur une base jetable. */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = 3930;
// Ce fichier est relu par chaque processus de test : le dossier n'est créé qu'une fois.
process.env.QUETE_E2E_DONNEES ??= mkdtempSync(join(tmpdir(), "quete-reel-"));
process.env.QUETE_E2E_CODE ??= "code-de-test-reel";

export default defineConfig({
  testDir: "e2e",
  testMatch: "reel.spec.ts",
  globalTeardown: "./e2e/reel-menage.ts",
  workers: 1,
  timeout: 600_000,
  reporter: [["list"]],
  use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, baseURL: `http://localhost:${PORT}`, locale: "fr-FR", serviceWorkers: "block" },
  webServer: {
    command: "node dist/server/index.js",
    url: `http://localhost:${PORT}/healthz`,
    env: { NODE_ENV: "production", PORT: String(PORT), DATA_DIR: process.env.QUETE_E2E_DONNEES, SIGNUP_CODE: process.env.QUETE_E2E_CODE },
    reuseExistingServer: false,
  },
});
