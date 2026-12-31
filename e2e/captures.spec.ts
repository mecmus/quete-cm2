/* Captures de travail : `CAPTURES=dossier npx playwright test captures`. */
import { test } from "@playwright/test";
import type { AnswerResult } from "../shared/contract";
import { bonneReponse, commencer, entrerDansLeJeu, entrerSansRemise, mauvaiseReponse, repondre, seConnecter } from "./outils";

const DOSSIER = process.env.CAPTURES;
test.skip(!DOSSIER, "Captures à la demande (variable CAPTURES).");

const VUES: [string, number, number][] = [["village", 48, 37], ["foret", 22, 31], ["montagne", 46, 13], ["ruines", 79, 37], ["port", 48, 60], ["boutique", 40, 33], ["sommet", 30, 9], ["clairiere", 9, 42]];
const MODES: [string, string][] = [["dalles", "OldMan"], ["duel", "OldWoman"], ["coffre", "Monk"], ["grenouille", "MaskFrog"], ["mots", "Shaman"], ["gue", "NinjaBlue"]];

test("monde", async ({ page }, info) => {
  const shot = (n: string) => page.screenshot({ path: `${DOSSIER}/${info.project.name}-${n}.png` });
  const erreurs: string[] = [];
  page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && erreurs.push(m.text()));
  page.on("pageerror", (e) => erreurs.push(e.message));
  await page.goto("/");
  await page.waitForTimeout(500);
  await shot("connexion");
  await seConnecter(page);
  await shot("enfants");
  await entrerDansLeJeu(page);
  for (const [nom, x, y] of VUES) {
    await page.evaluate(([x, y]) => window.__quete.aller(x, y), [x, y]);
    await page.waitForTimeout(700);
    await shot(nom);
  }
  await page.evaluate(() => window.__quete.devant("OldMan"));
  await page.waitForTimeout(400);
  await page.keyboard.press("Space");
  await shot("dialogue");
  await page.keyboard.press("Escape");
  await page.locator(".ouvrir-journal").click();
  await shot("journal");
  console.log(erreurs.join("\n"));
});

test("modes", async ({ page }, info) => {
  const shot = (n: string) => page.screenshot({ path: `${DOSSIER}/${info.project.name}-${n}.png` });
  for (const [mode, pnj] of MODES) {
    await entrerDansLeJeu(page);
    const c = await commencer(page, pnj);
    await page.waitForTimeout(600);
    await shot(`mode-${mode}`);
    const juste = await bonneReponse(page, c.id);
    await repondre(page, c.question, mode === "coffre" || mode === "dalles" ? mauvaiseReponse(c.question, juste) : juste);
    await page.waitForTimeout(300);
    await shot(`mode-${mode}-correction`);
  }
});

test("petits écrans et cas particuliers", async ({ page }, info) => {
  test.skip(info.project.name !== "tablette", "Une seule passe suffit.");
  for (const [nom, width, height] of [["portrait", 360, 740], ["paysage", 740, 360], ["grand", 1920, 1080]] as const) {
    await page.setViewportSize({ width, height });
    const shot = (n: string) => page.screenshot({ path: `${DOSSIER}/${nom}-${n}.png` });
    await page.request.post("/__test/reset");
    await page.goto("/");
    await shot("connexion");
    await entrerDansLeJeu(page);
    await page.evaluate(() => window.__quete.devant("OldMan"));
    await page.waitForTimeout(600);
    await shot("monde");
    for (const [mode, pnj] of MODES) {
      await entrerDansLeJeu(page);
      await commencer(page, pnj);
      await page.waitForTimeout(500);
      await shot(`mode-${mode}`);
      // Ce qui ne tient pas à l'écran doit rester accessible en faisant défiler.
      const [haut, vu] = await page.locator("dialog.epreuve").evaluate((d) => [d.scrollHeight, d.clientHeight]);
      console.log(nom, mode, haut > vu + 2 ? `défile de ${haut - vu}px` : "tient");
    }
    await entrerDansLeJeu(page);
    await page.locator(".ouvrir-boutique").click();
    await page.locator(".article").first().waitFor();
    await shot("boutique");
  }
});

test("gardien, bilan, fraction et coupure", async ({ page }, info) => {
  const shot = (n: string) => page.screenshot({ path: `${DOSSIER}/${info.project.name}-${n}.png` });
  await entrerDansLeJeu(page);
  await page.request.post("/__test/reussir", { data: { quetes: ["foret-bibliotheque", "foret-herbier", "foret-pont", "foret-echos"] } });
  await entrerSansRemise(page);
  await commencer(page, "GiantBamboo");
  await page.waitForTimeout(600);
  await shot("gardien");

  await entrerDansLeJeu(page);
  await commencer(page, "Villager3");
  await page.waitForTimeout(600);
  await shot("fraction");

  await entrerDansLeJeu(page);
  const c = await commencer(page, "NinjaBlue");
  let q = c.question;
  for (;;) {
    const attente = page.waitForResponse((r) => r.url().endsWith("/answer"));
    await repondre(page, q, await bonneReponse(page, c.id));
    const r = (await (await attente).json()) as AnswerResult;
    await page.locator(".continuer").click();
    if (!r.suivante) break;
    q = r.suivante.question;
  }
  await shot("bilan");

  await entrerDansLeJeu(page);
  await commencer(page, "Monk");
  await page.route("**/answer", (r) => r.abort());
  await page.getByLabel("Ta réponse").fill("x");
  await page.locator(".valider").click();
  await page.getByRole("button", { name: "Réessayer" }).waitFor();
  await shot("coupure");
});

test("boutique et parent", async ({ page }, info) => {
  const shot = (n: string) => page.screenshot({ path: `${DOSSIER}/${info.project.name}-${n}.png`, fullPage: true });
  await entrerDansLeJeu(page);
  await page.locator(".ouvrir-boutique").click();
  await page.locator(".article").first().waitFor();
  await shot("boutique-tenues");
  await page.getByRole("button", { name: "Temps d'écran" }).click();
  await page.locator('[data-id="ecran-15"] button').click();
  await page.getByRole("button", { name: "Oui, j'achète" }).click();
  await page.locator(".mes-bons").waitFor();
  await shot("boutique-ecran");
  await page.locator(".boutique .fermer").click();
  await page.locator(".sortir").click();
  await page.getByRole("button", { name: "Espace parent" }).click();
  await shot("pin");
  await page.getByLabel("Code parent").fill("1234");
  await page.getByRole("button", { name: "Ouvrir l'espace parent" }).click();
  await page.locator(".bons").waitFor();
  await shot("parent");
});
