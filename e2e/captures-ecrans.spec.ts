/* Captures des écrans de la 0.2 : `CAPTURES=dossier npx playwright test captures-ecrans`. */
import { expect, type Page, test } from "@playwright/test";
import type { Challenge } from "../shared/contract";
import { agir, COMPTE, ecouter, entrerDansLeJeu, jouerTout, marcher, voirProfesseur } from "./outils";

const DOSSIER = process.env.CAPTURES;
test.skip(!DOSSIER, "Captures à la demande (variable CAPTURES).");
test.setTimeout(900_000);

const FORMATS: [string, number, number][] = [["ordinateur", 1280, 800], ["tablette", 820, 1180], ["mobile", 360, 740], ["paysage", 740, 360]];

const parlerA = async (page: Page, pnj: string) => {
  await page.evaluate((p) => window.__quete.devant(p), pnj);
  await expect(page.locator(".invite")).toBeVisible();
  await agir(page);
  return ecouter(page);
};
const lance = async (page: Page, clic: () => Promise<unknown>) => {
  const r = page.waitForResponse((x) => x.url().endsWith("/challenges") && x.request().method() === "POST");
  await clic();
  return (await r).json() as Promise<Challenge>;
};
const retour = (page: Page) => page.getByRole("button", { name: "Retourner dans le monde" }).click();
const dehors = (page: Page) => marcher(page, "bas", () => expect.poll(() => page.evaluate(() => window.__quete.lieu() ?? "dehors")).toBe("dehors"));

for (const [nom, width, height] of FORMATS)
  test(`écrans de la 0.2 : ${nom}`, async ({ page }, info) => {
    test.skip(info.project.name !== "tablette", "Une seule passe couvre tous les formats.");
    await page.setViewportSize({ width, height });
    const shot = async (n: string) => {
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${DOSSIER}/${nom}-${n}.png` });
    };
    await page.request.post("/__test/reset");
    await page.goto("/");
    await shot("connexion");
    await entrerDansLeJeu(page);
    await shot("monde");
    await parlerA(page, "OldMan");
    await shot("niveaux");
    const c = await lance(page, () => page.locator('[data-niveau="1"]').click());
    await shot("epreuve");
    await jouerTout(page, c);
    await shot("bilan-niveau");
    await retour(page);

    const d = await voirProfesseur(page, "calcul", "Maître Abaque");
    await shot("professeur");
    await d.getByRole("button", { name: "Écouter la leçon" }).click();
    await shot("lecon");
    const lecon = page.locator("dialog.lecon");
    while (await lecon.locator(".suivante").count()) await lecon.locator(".suivante").click();
    await shot("lecon-fin");
    await lecon.getByRole("button", { name: "Passer l'examen" }).click();
    await shot("annonce");
    const ex = await lance(page, () => page.locator(".annonce-examen .commencer").click());
    await shot("examen");
    await jouerTout(page, ex);
    await shot("fete");
    await retour(page);
    await shot("maison");
    await dehors(page);

    await page.locator(".ouvrir-badges").click();
    await shot("badges");
    await page.locator("dialog.badges .fermer").click();
    await page.evaluate(() => window.__quete.aller(13, 12));
    await expect(page.locator(".invite")).toContainText("dégager");
    await agir(page);
    await page.evaluate(() => window.__quete.aller(13, 5));
    await expect(page.locator(".invite")).toContainText("coffre");
    await shot("mine");
    await agir(page);
    await ecouter(page);
    await shot("tresor-dialogue");
    const t = await lance(page, () => page.locator("dialog.dialogue .commencer").click());
    await jouerTout(page, t);
    await shot("tresor");
    await retour(page);

    const gr = await voirProfesseur(page, "conjugaison", "Maître Verbo");
    await gr.getByRole("button", { name: "Passer l'examen" }).click();
    const rate = await lance(page, () => page.locator(".annonce-examen .commencer").click());
    await jouerTout(page, rate, 2);
    await shot("sans-badge");
    await retour(page);
    await dehors(page);

    await page.getByRole("button", { name: "Sortir" }).click();
    await page.getByRole("button", { name: "Espace parent" }).click();
    await page.getByLabel("Code parent").fill(COMPTE.pin);
    await page.getByRole("button", { name: "Ouvrir l'espace parent" }).click();
    await page.locator('[data-matiere="histoire"]').uncheck();
    await page.locator('[data-domaine="grammaire"]').uncheck();
    await page.getByRole("button", { name: "Enregistrer le programme" }).click();
    await expect(page.locator(".message-programme")).toContainText("enregistré");
    await page.locator(".progres").screenshot({ path: `${DOSSIER}/${nom}-parent.png` });
    await page.getByRole("button", { name: "Fermer l'espace parent" }).click();
    await page.getByRole("button", { name: "Léa" }).click();
    await page.waitForFunction(() => window.__quete.pret);
    await page.evaluate(() => window.__quete.devant("Noble"));
    await shot("carte-hors");
    await page.locator(".ouvrir-journal").click();
    await page.locator(".hors-programme summary").click();
    await page.locator(".hors-programme").scrollIntoViewIfNeeded();
    await shot("journal-hors");
    await page.locator("dialog.journal .fermer").click();
    await voirProfesseur(page, "histoire", "Archiviste Chronos");
    await shot("professeur-hors");
  });

test("maisons et lieux secrets", async ({ page }, info) => {
  await entrerDansLeJeu(page);
  await page.evaluate(() => window.__quete.outils(["hache", "pioche", "marteau", "rame"]));
  const shot = async (n: string) => {
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${DOSSIER}/${info.project.name}-${n}.png` });
  };
  for (const [n, x, y] of [["clairiere", 6, 62], ["secret-mine", 14, 7], ["crypte", 87, 61]] as const) {
    await page.evaluate(([x, y]) => window.__quete.aller(x, y), [x, y]);
    await shot(n);
  }
  await page.evaluate(() => window.__quete.porte("conjugaison"));
  await marcher(page, "haut", () => expect.poll(() => page.evaluate(() => window.__quete.lieu())).toBe("conjugaison"));
  await shot("salle");
});
