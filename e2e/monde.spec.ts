/** Les maisons des professeurs et les lieux secrets, au clavier (ordinateur) et au doigt (tablette). */
import { expect, type Page, test } from "@playwright/test";
import { PROFESSEURS } from "../shared/professeurs";
import { agir, entrerDansLeJeu, maintenir, tactile } from "./outils";

const erreurs: string[] = [];
test.beforeEach(({ page }) => {
  erreurs.length = 0;
  page.on("pageerror", (e) => erreurs.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && erreurs.push(m.text()));
});
test.afterEach(() => expect(erreurs).toEqual([]));

/** Marche avec la flèche du clavier ou la croix tactile, jusqu'à ce que `jusqua` soit rempli. */
async function marcher(page: Page, sens: "haut" | "bas", jusqua: () => Promise<unknown>) {
  if (await tactile(page)) return maintenir(page, sens === "haut" ? "Monter" : "Descendre", jusqua);
  const touche = sens === "haut" ? "ArrowUp" : "ArrowDown";
  await page.keyboard.down(touche);
  await jusqua();
  await page.keyboard.up(touche);
}

const lieu = (page: Page) => page.evaluate(() => window.__quete.lieu() ?? "dehors");

test("entrer dans une maison en marchant, parler au professeur, ressortir devant la porte", async ({ page }) => {
  await entrerDansLeJeu(page);
  await page.evaluate(() => window.__quete.porte("conjugaison"));
  const devant = await page.evaluate(() => window.__quete.position());
  await marcher(page, "haut", () => expect.poll(() => lieu(page)).toBe("conjugaison"));
  // Dedans, la position enregistrée reste celle du dehors, devant la porte.
  expect(await page.evaluate(() => window.__quete.position())).toEqual(devant);

  const prof = PROFESSEURS.find((p) => p.domaine === "conjugaison")!;
  await marcher(page, "haut", () => expect(page.locator(".invite")).toContainText(`parler à ${prof.nom}`));
  await agir(page);
  const dialogue = page.getByRole("dialog", { name: prof.nom });
  await expect(dialogue).toContainText(prof.accueil[0]);
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toHaveCount(0);

  await marcher(page, "bas", () => expect.poll(() => lieu(page), { timeout: 15_000 }).toBe("dehors"));
  const apres = await page.evaluate(() => window.__quete.position());
  expect(Math.abs(apres.x - devant.x)).toBeLessThan(12);
  expect(apres.y).toBeGreaterThanOrEqual(devant.y);
});

test("chacune des huit maisons s'ouvre et se quitte", async ({ page }) => {
  await entrerDansLeJeu(page);
  for (const p of PROFESSEURS) {
    await page.evaluate((d) => window.__quete.porte(d), p.domaine);
    await marcher(page, "haut", () => expect.poll(() => lieu(page), { message: p.domaine }).toBe(p.domaine));
    await marcher(page, "bas", () => expect.poll(() => lieu(page), { message: p.domaine }).toBe("dehors"));
  }
});

test("sans l'outil, l'obstacle dit quel professeur aller voir ; avec, il cède", async ({ page }) => {
  await entrerDansLeJeu(page);
  // Juste à droite du tronc qui ferme la clairière.
  await page.evaluate(() => window.__quete.aller(13, 61));
  await expect(page.locator(".invite")).toContainText("regarder ce qui barre le passage");
  await agir(page);
  const dialogue = page.getByRole("dialog", { name: "Un gros tronc" });
  await dialogue.getByRole("button", { name: "Suivant" }).click();
  await expect(dialogue).toContainText("Va voir Maître Verbo");
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.__quete.outils(["hache"]));
  await page.evaluate(() => window.__quete.aller(14, 61));
  await page.evaluate(() => window.__quete.aller(13, 61));
  await agir(page);
  await expect(page.locator(".invite")).toBeHidden();
});

test("avec la rame, la barque mène à l'île et son coffre", async ({ page }) => {
  await entrerDansLeJeu(page);
  await page.evaluate(() => window.__quete.outils(["rame"]));
  await page.evaluate(() => window.__quete.aller(63, 63));
  await expect(page.locator(".invite")).toContainText("prendre la barque");
  await agir(page);
  await expect.poll(() => page.evaluate(() => window.__quete.position().x)).toBeGreaterThan(68 * 16);
  await page.evaluate(() => window.__quete.aller(72, 61));
  await expect(page.locator(".invite")).toContainText("ouvrir le coffre");
  await agir(page);
  await expect(page.getByRole("dialog", { name: "Le coffre au trésor" })).toBeVisible();
});
