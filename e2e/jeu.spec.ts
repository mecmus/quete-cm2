/** Parcours de l'enfant et du parent, sur ordinateur et sur tablette tactile. */
import { expect, test } from "@playwright/test";
import { agir, bonneReponse, commencer, COMPTE, entrerDansLeJeu, maintenir, mauvaiseReponse, repondre, seConnecter, tactile } from "./outils";
import type { Page } from "@playwright/test";
import { TENUES_DE_DEPART } from "../shared/boutique";
import type { AnswerResult, Challenge, PublicQuestion } from "../shared/contract";

/** Aucune erreur dans la console, donc rien qui enfreigne la politique de sécurité. */
const erreurs: string[] = [];
test.beforeEach(({ page }) => {
  erreurs.length = 0;
  page.on("pageerror", (e) => erreurs.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && erreurs.push(m.text()));
});
test.afterEach(() => expect(erreurs).toEqual([]));

test("connexion : erreur lisible, puis choix du joueur, sans rien garder", async ({ page }) => {
  await page.request.post("/__test/reset");
  await page.goto("/");
  await page.getByLabel("Identifiant de la famille").fill(COMPTE.login);
  await page.getByLabel("Mot de passe").fill("pas-le-bon");
  await page.getByRole("button", { name: "Entrer dans le jeu" }).click();
  await expect(page.getByRole("alert")).toHaveText("Identifiant ou mot de passe incorrect.");
  await page.getByLabel("Mot de passe").fill(COMPTE.password);
  await page.getByRole("button", { name: "Entrer dans le jeu" }).click();
  await expect(page.getByRole("heading", { name: "Qui joue ?" })).toBeVisible();
  const garde = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]));
  expect(garde).not.toContain(COMPTE.password);
});

test("créer une famille puis un premier joueur", async ({ page }) => {
  await page.request.post("/__test/reset");
  await page.goto("/");
  await page.getByRole("button", { name: "Créer une famille" }).click();
  await page.getByLabel("Code d'invitation").fill(COMPTE.signupCode);
  await page.getByLabel("Identifiant de la famille").fill("martin");
  await page.getByLabel("Mot de passe").fill("un-long-secret");
  await page.getByLabel("Code parent").fill("4321");
  await page.getByRole("button", { name: "Créer la famille" }).click();
  await page.getByRole("button", { name: "Espace parent" }).click();
  await page.getByLabel("Code parent").fill("4321");
  await page.getByRole("button", { name: "Ouvrir l'espace parent" }).click();
  await page.getByLabel("Pseudo").fill("Tom");
  await page.getByRole("button", { name: "Ajouter ce joueur" }).click();
  await expect(page.getByRole("heading", { name: "Tom" })).toBeVisible();
  await page.getByRole("button", { name: "Fermer l'espace parent" }).click();
  await expect(page.getByRole("button", { name: "Tom" })).toBeVisible();
});

test("aller parler à un personnage avec le clavier ou les doigts", async ({ page }) => {
  await entrerDansLeJeu(page);
  await page.evaluate(() => window.__quete.devant("OldMan", 2));
  await expect(page.locator(".invite")).toBeHidden();
  const avant = await page.evaluate(() => window.__quete.position().y);
  const arrive = () => expect(page.locator(".invite")).toContainText("Papi Léon");
  if (await tactile(page)) await maintenir(page, "Monter", arrive);
  else {
    await page.keyboard.down("ArrowUp");
    await arrive();
    await page.keyboard.up("ArrowUp");
  }
  expect(await page.evaluate(() => window.__quete.position().y)).toBeLessThan(avant - 16);
  await agir(page);
  await expect(page.getByRole("dialog", { name: "Papi Léon" })).toContainText("Bienvenue au village");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toHaveCount(0);
});

test("ZQSD déplace le héros et l'épée coupe un buisson", async ({ page }) => {
  await entrerDansLeJeu(page);
  test.skip(await tactile(page), "Clavier seulement.");
  const x = await page.evaluate(() => window.__quete.position().x);
  await page.keyboard.down("q");
  await expect.poll(() => page.evaluate(() => window.__quete.position().x)).toBeLessThan(x);
  await page.keyboard.up("q");

  // Se placer au-dessus d'un buisson et frapper vers le bas.
  const avant = await page.evaluate(() => window.__quete.buissons());
  const { construireCarte } = await import("../client/monde/carte");
  const carte = construireCarte();
  const b = carte.buissons.find((c) => !carte.murs[(c.y - 1) * 96 + c.x] && !carte.buissons.some((o) => o.x === c.x && o.y === c.y - 1))!;
  await page.evaluate(([x, y]) => window.__quete.aller(x, y), [b.x, b.y - 1]);
  await page.keyboard.press("Space");
  await expect.poll(() => page.evaluate(() => window.__quete.buissons())).toBeLessThan(avant);
});

/** Joue toute l'épreuve avec les bonnes réponses, sauf les `fautes` premières. */
async function terminer(page: Page, c: Challenge, fautes = 0, premier?: (q: PublicQuestion) => Promise<AnswerResult>) {
  let question = c.question;
  for (let tour = 0; tour < 30; tour++) {
    const attente = page.waitForResponse((r) => r.url().endsWith("/answer"));
    let resultat: AnswerResult;
    if (premier && tour === 0) resultat = await premier(question);
    else {
      const juste = await bonneReponse(page, c.id);
      await repondre(page, question, tour < fautes ? mauvaiseReponse(question, juste) : juste);
      resultat = (await (await attente).json()) as AnswerResult;
    }
    void attente.catch(() => {});
    if (tour >= fautes) expect(resultat.correct).toBe(true);
    await page.locator("dialog.epreuve .continuer").click();
    if (!resultat.suivante) return resultat;
    question = resultat.suivante.question;
  }
  throw new Error("L'épreuve ne finit pas.");
}

const EPREUVES = [["dalles", "OldMan", "village-bienvenue"], ["duel", "OldWoman", "village-panier"], ["coffre", "Monk", "foret-bibliotheque"], ["grenouille", "MaskFrog", "montagne-grenouille"], ["mots", "Shaman", "foret-herbier"], ["gue", "NinjaBlue", "montagne-gourdes"]] as const;

for (const [mode, pnj, quete] of EPREUVES)
  test(`réussir une épreuve : ${mode}`, async ({ page }) => {
    await entrerDansLeJeu(page);
    const c = await commencer(page, pnj);
    expect(c.mode).toBe(mode);
    // Sur ordinateur, la première dalle se rejoint en marchant avec les flèches.
    const marcher = mode === "dalles" && !(await tactile(page)) ? async (q: PublicQuestion) => {
      if (q.format !== "choix") throw new Error("dalles : choix attendu");
      const i = q.choix.indexOf(String(await bonneReponse(page, c.id)));
      const touches = [i % 2 ? "ArrowRight" : "ArrowLeft", i < 2 ? "ArrowUp" : "ArrowDown"];
      const attente = page.waitForResponse((r) => r.url().endsWith("/answer"));
      await expect(page.locator(".dalle")).toHaveCount(q.choix.length);
      // On garde les flèches jusqu'à ce que la dalle compte : la réponse part alors toute seule.
      for (const t of touches) await page.keyboard.down(t);
      const resultat = (await (await attente).json()) as AnswerResult;
      for (const t of touches) await page.keyboard.up(t);
      return resultat;
    } : undefined;
    const r = await terminer(page, c, 0, marcher);
    expect(r.fin?.reussie).toBe(true);
    await expect(page.getByRole("heading", { name: "Épreuve réussie !" })).toBeVisible();
    await expect(page.locator(".gains .bonus")).toHaveText(`+${r.fin!.bonus}`);
    await page.getByRole("button", { name: "Retourner dans le monde" }).click();
    expect(await page.evaluate((id) => window.__quete.etat().quetes.find((q) => q.id === id)?.statut, quete)).toBe("reussie");
  });

test("rater une question : correction, fiche, et la question revient", async ({ page }) => {
  await entrerDansLeJeu(page);
  const c = await commencer(page, "Monk");
  const juste = await bonneReponse(page, c.id);
  await repondre(page, c.question, mauvaiseReponse(c.question, juste));
  const correction = page.locator(".correction");
  await expect(correction).toContainText("Pas encore");
  await expect(correction.locator(".solution")).toContainText(String(juste));
  await expect(correction.locator(".fiche")).toBeVisible();
  await expect(correction).toContainText("reviendra");
  await expect(page.getByRole("img", { name: "2 coeurs sur 3" })).toBeVisible();
  await page.getByRole("button", { name: "J'ai lu, je continue" }).click();
  await expect(page.locator(".avance")).toHaveText("Question 2 sur 7");
});

test("coupure réseau : la réponse est gardée et repart", async ({ page }) => {
  await entrerDansLeJeu(page);
  const c = await commencer(page, "Monk");
  const juste = String(await bonneReponse(page, c.id));
  await page.route("**/answer", (r) => r.abort());
  await page.getByLabel("Ta réponse").fill(juste);
  await page.getByRole("button", { name: "Ouvrir le cadenas" }).click();
  await expect(page.getByRole("dialog", { name: "Connexion coupée" })).toContainText("Ta réponse est gardée");
  await page.unroute("**/answer");
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(page.locator(".correction")).toContainText("Bravo");
});

test("session expirée : retour à la connexion", async ({ page }) => {
  await entrerDansLeJeu(page);
  await page.request.post("/__test/expirer");
  await page.locator(".ouvrir-boutique").click();
  await expect(page.getByRole("heading", { name: "Se connecter" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("déconnecté");
  await expect(page.locator("dialog, canvas")).toHaveCount(0);
});

for (const [cas, attendu] of [["périmée (410)", "duré trop longtemps"], ["remplacée ailleurs (404)", "remplacée"]] as const)
  test(`épreuve ${cas} : message, retour au personnage`, async ({ page }) => {
    await entrerDansLeJeu(page);
    const c = await commencer(page, "Monk");
    const juste = String(await bonneReponse(page, c.id));
    if (cas.includes("410")) await page.request.post("/__test/perimer");
    else {
      const id = await page.evaluate(() => window.__quete.etat().enfant.id);
      await page.request.post(`/api/children/${id}/challenges`, { headers: { "X-Requested-With": "quete" }, data: { training: "foret" } });
    }
    await page.getByLabel("Ta réponse").fill(juste);
    await page.getByRole("button", { name: "Ouvrir le cadenas" }).click();
    await expect(page.getByRole("dialog", { name: "Cette épreuve est à recommencer" })).toContainText(attendu);
    await page.getByRole("button", { name: "D'accord" }).click();
    await expect(page.locator("dialog")).toHaveCount(0);
    await expect(page.locator(".invite")).toContainText("Frère Basile");
    expect((await commencer(page, "Monk")).index).toBe(0);
  });

test("tenues de départ : celles du catalogue partagé", async ({ page }) => {
  await seConnecter(page);
  await page.getByRole("button", { name: "Espace parent" }).click();
  await page.getByLabel("Code parent").fill(COMPTE.pin);
  await page.getByRole("button", { name: "Ouvrir l'espace parent" }).click();
  await expect(page.locator(".tenues input")).toHaveCount(TENUES_DE_DEPART.length);
  expect(await page.locator(".tenues input").evaluateAll((l) => l.map((i) => (i as HTMLInputElement).value))).toEqual(TENUES_DE_DEPART);
});

test("acheter une tenue et la porter", async ({ page }) => {
  await entrerDansLeJeu(page);
  await page.locator(".ouvrir-boutique").click();
  const article = page.locator('[data-id="skin-NinjaRed"]');
  await article.getByRole("button", { name: "Acheter" }).click();
  await page.getByRole("button", { name: "Oui, j'achète" }).click();
  await article.getByRole("button", { name: "Porter" }).click();
  await expect(article).toContainText("Tu la portes");
  await expect(page.locator(".solde")).toHaveText("400 points");
  expect(await page.evaluate(() => window.__quete.etat().enfant.skin)).toBe("NinjaRed");
});

test("demander un bon, puis le parent le valide", async ({ page }) => {
  await entrerDansLeJeu(page);
  await page.locator(".ouvrir-boutique").click();
  await page.getByRole("button", { name: "Temps d'écran" }).click();
  await page.locator('[data-id="ecran-15"]').getByRole("button", { name: "Acheter" }).click();
  await page.getByRole("button", { name: "Oui, j'achète" }).click();
  await expect(page.locator(".mes-bons")).toContainText("En attente");
  await page.getByRole("button", { name: "Fermer" }).click();
  await page.getByRole("button", { name: "Sortir" }).click();

  await page.getByRole("button", { name: "Espace parent" }).click();
  await page.getByLabel("Code parent").fill("0000");
  await page.getByRole("button", { name: "Ouvrir l'espace parent" }).click();
  await expect(page.getByRole("alert")).toHaveText("Ce code parent n'est pas le bon.");
  await page.getByLabel("Code parent").fill(COMPTE.pin);
  await page.getByRole("button", { name: "Ouvrir l'espace parent" }).click();
  await page.getByRole("button", { name: "Valider" }).click();
  await expect(page.locator(".bons")).toContainText("Aucun bon en attente");
  await page.getByText("Derniers bons décidés").click();
  await expect(page.locator(".bons")).toContainText("Validé");
});

test("journal : suivre une autre quête", async ({ page }) => {
  await seConnecter(page);
  await page.getByRole("button", { name: "Léa" }).click();
  await page.waitForFunction(() => window.__quete.pret);
  await page.locator(".ouvrir-journal").click();
  await page.getByRole("button", { name: "Suivre la quête Les verbes envolés" }).click();
  await expect(page.locator(".fleche-quete .nom")).toHaveText("Frère Basile, le bibliothécaire");
});
