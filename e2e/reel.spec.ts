/**
 * Parcours complet contre le vrai serveur compilé, en production : ni accès de test dans le client, ni porte
 * dérobée dans le serveur. Le test lit (et complète) la base jetable directement, comme le ferait un administrateur.
 */
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect, type Page, test } from "@playwright/test";
import { type Epreuve, serie } from "../server/epreuves";
import type { Answer, AnswerResult, Challenge } from "../shared/contract";
import { jourParis } from "../shared/points";
import { mauvaiseReponse, repondre } from "./outils";

const COMPTE = { login: "famille-reelle", password: "un-long-secret", pin: "4321" };

function base<T>(travail: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(join(process.env.QUETE_E2E_DONNEES!, "quete.db"));
  try {
    db.exec("PRAGMA busy_timeout = 5000");
    return travail(db);
  } finally {
    db.close();
  }
}

/** La bonne réponse, recalculée à partir de la graine enregistrée par le serveur. */
function bonneReponse(cid: string): Answer {
  const e = base((db) => db.prepare("SELECT * FROM epreuves WHERE id = ?").get(cid)) as Epreuve;
  return serie(e)[(JSON.parse(e.file) as number[])[e.position]].reponse;
}

const enfantEnBase = () => base((db) => ({ ...db.prepare("SELECT id, skin, compagnon, x, y FROM enfants").get() })) as { id: string; skin: string; compagnon: string | null; x: number | null; y: number | null };

async function entrer(page: Page) {
  await page.getByRole("button", { name: "Léo" }).click();
  await expect(page.locator(".points-total")).toBeVisible();
  await expect(page.locator(".toile canvas")).toBeVisible();
  // La boucle du monde tourne : la mini-carte est dessinée.
  await expect.poll(() => page.locator(".mini-carte canvas").evaluate((c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(96, 72, 1, 1).data[3])).toBeGreaterThan(0);
}

/** Marche d'environ `pixels` : compte le temps comme le jeu (50 ms au plus par image), même sur une machine lente. */
async function marcher(page: Page, touche: string, pixels: number) {
  await page.keyboard.down(touche);
  await page.evaluate((duree) => new Promise<void>((fini) => {
    let total = 0, avant = performance.now();
    requestAnimationFrame(function image(t) {
      total += Math.max(0, Math.min(t - avant, 50));
      avant = t;
      if (total >= duree) fini();
      else requestAnimationFrame(image);
    });
  }), (pixels / 82) * 1000);
  await page.keyboard.up(touche);
}

/** Du point de départ à Papi Léon, au clavier. */
async function allerVoirLeon(page: Page) {
  await marcher(page, "ArrowUp", 28);
  await page.keyboard.down("ArrowLeft");
  await expect(page.locator(".invite")).toContainText("Papi Léon", { timeout: 5000 });
  await page.keyboard.up("ArrowLeft");
}

async function ouvrirEpreuve(page: Page, bouton: "Commencer" | "Rejouer"): Promise<Challenge> {
  await page.keyboard.press("Space");
  const dialogue = page.locator("dialog.dialogue");
  while (await dialogue.locator(".suivant").count()) await dialogue.locator(".suivant").click();
  const reponse = page.waitForResponse((r) => r.url().endsWith("/challenges") && r.request().method() === "POST");
  await dialogue.getByRole("button", { name: bouton }).click();
  return (await reponse).json() as Promise<Challenge>;
}

/** Joue l'épreuve jusqu'au bilan ; les `fautes` premières réponses sont fausses et la correction est vérifiée. */
async function jouer(page: Page, c: Challenge, fautes = 0) {
  let question = c.question;
  for (let tour = 0; tour < 30; tour++) {
    const juste = bonneReponse(c.id);
    const attente = page.waitForResponse((r) => r.url().endsWith("/answer"));
    await repondre(page, question, tour < fautes ? mauvaiseReponse(question, juste) : juste);
    const r = (await (await attente).json()) as AnswerResult;
    expect(r.correct).toBe(tour >= fautes);
    if (tour < fautes) {
      await expect(page.locator(".correction")).toContainText("Pas encore");
      await expect(page.locator(".correction .solution")).toContainText(r.solution);
      await expect(page.locator(".correction")).toContainText("reviendra");
    }
    await page.locator("dialog.epreuve .continuer").click();
    if (!r.suivante) return r.fin!;
    question = r.suivante.question;
  }
  throw new Error("L'épreuve ne finit pas.");
}

const retour = (page: Page) => page.getByRole("button", { name: "Retourner dans le monde" }).click();

async function acheter(page: Page, id: string) {
  await page.locator(`[data-id="${id}"]`).getByRole("button", { name: "Acheter" }).click();
  await page.getByRole("button", { name: "Oui, j'achète" }).click();
}

async function espaceParent(page: Page) {
  await page.getByRole("button", { name: "Espace parent" }).click();
  await page.getByLabel("Code parent").fill(COMPTE.pin);
  await page.getByRole("button", { name: "Ouvrir l'espace parent" }).click();
}

test("de la création de la famille au bon d'écran validé", async ({ page, context }) => {
  const erreurs: string[] = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && erreurs.push(m.text()));

  await test.step("créer la famille : cookie Secure accepté sur http://localhost", async () => {
    await page.goto("/");
    await page.getByRole("button", { name: "Créer une famille" }).click();
    await page.getByLabel("Code d'invitation").fill(process.env.QUETE_E2E_CODE!);
    await page.getByLabel("Identifiant de la famille").fill(COMPTE.login);
    await page.getByLabel("Mot de passe").fill(COMPTE.password);
    await page.getByLabel("Code parent").fill(COMPTE.pin);
    await page.getByRole("button", { name: "Créer la famille" }).click();
    await expect(page.getByRole("heading", { name: "Qui joue ?" })).toBeVisible();
    expect(await context.cookies()).toEqual([expect.objectContaining({ name: "quete_session", secure: true, httpOnly: true, sameSite: "Strict" })]);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Qui joue ?" })).toBeVisible();
    expect(await page.evaluate(() => "__quete" in window)).toBe(false);
  });

  await test.step("mode parent : créer un enfant", async () => {
    await espaceParent(page);
    await page.getByLabel("Pseudo").fill("Léo");
    await page.locator(".tenues label", { hasText: "Petit explorateur" }).click();
    await page.getByRole("button", { name: "Ajouter ce joueur" }).click();
    await expect(page.getByRole("heading", { name: "Léo" })).toBeVisible();
    await page.getByRole("button", { name: "Fermer l'espace parent" }).click();
    expect(enfantEnBase().skin).toBe("Child");
  });

  await test.step("parler à Papi Léon et réussir la quête", async () => {
    await entrer(page);
    await allerVoirLeon(page);
    const fin = await jouer(page, await ouvrirEpreuve(page, "Commencer"));
    expect(fin).toMatchObject({ reussie: true, points: 40, bonus: 75 });
    await retour(page);
    await expect(page.locator(".points-total")).toHaveText("★ 115 points");
  });

  await test.step("rater une question : correction, puis les points montent", async () => {
    const fin = await jouer(page, await ouvrirEpreuve(page, "Rejouer"), 1);
    expect(fin.points).toBeGreaterThan(0);
    await retour(page);
    await expect(page.locator(".points-total")).toHaveText(`★ ${115 + fin.points} points`);
  });

  await test.step("épreuve remplacée ailleurs (404) puis périmée (410)", async () => {
    for (const [casser, attendu] of [
      [() => page.request.post(`/api/children/${enfantEnBase().id}/challenges`, { headers: { "X-Requested-With": "quete" }, data: { training: "foret" } }), "remplacée"],
      [() => base((db) => db.prepare("UPDATE epreuves SET expire_le = 0").run()), "duré trop longtemps"],
    ] as const) {
      const c = await ouvrirEpreuve(page, "Rejouer");
      const juste = bonneReponse(c.id);
      await casser();
      await page.locator(`.dalle[data-choix=${JSON.stringify(juste)}]`).click();
      await expect(page.getByRole("dialog", { name: "Cette épreuve est à recommencer" })).toContainText(attendu);
      await page.getByRole("button", { name: "D'accord" }).click();
      await expect(page.locator("dialog")).toHaveCount(0);
    }
  });

  await test.step("boutique : tenue, compagnon emmené puis laissé, bon d'écran", async () => {
    await page.getByRole("button", { name: "Sortir" }).click();
    base((db) => db.prepare("INSERT INTO mouvements (enfant_id, type, montant, reference, jour, reduit, cree_le) VALUES (?, 'gain', 2000, 'essai-e2e', ?, 0, ?)")
      .run(enfantEnBase().id, jourParis(Date.now()), Date.now()));
    await entrer(page);
    await page.locator(".ouvrir-boutique").click();
    await acheter(page, "skin-Villager");
    await page.locator('[data-id="skin-Villager"]').getByRole("button", { name: "Porter" }).click();
    await expect(page.locator('[data-id="skin-Villager"]')).toContainText("Tu la portes");
    expect(enfantEnBase().skin).toBe("Villager");

    await page.getByRole("button", { name: "Compagnons" }).click();
    const poulette = page.locator('[data-id="compagnon-Chicken"]');
    await acheter(page, "compagnon-Chicken");
    await poulette.getByRole("button", { name: "Emmener" }).click();
    await expect(poulette).toContainText("Il te suit");
    expect(enfantEnBase().compagnon).toBe("Chicken");
    await poulette.getByRole("button", { name: "Laisser au village" }).click();
    await expect(poulette.getByRole("button", { name: "Emmener" })).toBeVisible();
    expect(enfantEnBase().compagnon).toBeNull();

    await page.getByRole("button", { name: "Temps d'écran" }).click();
    await acheter(page, "ecran-15");
    await expect(page.locator(".mes-bons")).toContainText("En attente");
    await page.getByRole("button", { name: "Fermer" }).click();
  });

  let points = "";
  await test.step("le parent valide le bon", async () => {
    points = (await page.locator(".points-total").textContent())!;
    await page.getByRole("button", { name: "Sortir" }).click();
    await espaceParent(page);
    await page.getByRole("button", { name: "Valider" }).click();
    await expect(page.locator(".bons")).toContainText("Aucun bon en attente");
    await page.getByRole("button", { name: "Fermer l'espace parent" }).click();
  });

  await test.step("recharger : points et position sont retrouvés", async () => {
    await entrer(page);
    const avant = enfantEnBase();
    await marcher(page, "ArrowDown", 48);
    // Le rechargement seul (sans « Sortir ») doit enregistrer la position.
    await page.reload();
    await expect.poll(() => enfantEnBase().y).toBeGreaterThan(avant.y! + 16);
    const { x, y } = enfantEnBase();
    await entrer(page);
    await expect(page.locator(".points-total")).toHaveText(points);
    // Ressortir sans bouger renvoie la position où le héros a été reposé.
    const envoi = page.waitForRequest((r) => r.url().endsWith("/position") && r.method() === "PUT");
    await page.getByRole("button", { name: "Sortir" }).click();
    expect((await envoi).postDataJSON()).toEqual({ x, y });
  });

  expect(erreurs).toEqual([]);
});
