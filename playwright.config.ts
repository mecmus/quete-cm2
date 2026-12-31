import { defineConfig, devices } from "@playwright/test";

const PORT = 3920;

export default defineConfig({
  testDir: "e2e",
  // Le vrai serveur a sa propre configuration : playwright.reel.config.ts.
  testIgnore: "reel.spec.ts",
  // Un seul faux serveur en mémoire pour tous : les tests passent l'un après l'autre.
  workers: 1,
  timeout: 90_000,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, locale: "fr-FR", serviceWorkers: "block" },
  projects: [
    { name: "ordinateur", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "tablette", use: { ...devices["Desktop Chrome"], viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true } },
  ],
  webServer: { command: "npx tsx e2e/serveur-factice.ts", url: `http://localhost:${PORT}/api/session`, env: { PORT: String(PORT) }, reuseExistingServer: false },
});
