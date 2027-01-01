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
import { ecouter, mauvaiseReponse, repondre } from "./outils";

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

/** Garde une touche enfoncée jusqu'à l'état attendu : jamais une durée, qui varie avec la charge de la machine. */
async function tenir(page: Page, touche: string, jusqua: () => Promise<unknown>) {
  await page.keyboard.down(touche);
  await jusqua();
  await page.keyboard.up(touche);
}
const inviteDit = (page: Page, texte: string) => () => expect(page.locator(".invite")).toContainText(texte, { timeout: 60_000 });

/** Les positions en cours d'envoi : il faut les laisser arriver avant d'écrire dans la base. */
const enVol = new Set<unknown>();

/** Repose le héros ailleurs, comme le ferait un administrateur : la position enregistrée est reprise à l'entrée. */
async function reposer(page: Page, x: number, y: number) {
  await page.getByRole("button", { name: "Sortir" }).click();
  await expect.poll(() => enVol.size).toBe(0);
  base((db) => db.prepare("UPDATE enfants SET x = ?, y = ?").run(x * 16 + 8, y * 16 + 6));
  await entrer(page);
}

/** Du village à Papi Léon, au clavier. */
async function allerVoirLeon(page: Page) {
  await reposer(page, 46, 37);
  await tenir(page, "ArrowLeft", inviteDit(page, "Papi Léon"));
}

async function ouvrirEpreuve(page: Page, bouton: "Commencer" | "Rejouer"): Promise<Challenge> {
  await page.keyboard.press("Space");
  const dialogue = page.locator("dialog.dialogue");
  while (await dialogue.locator(".suivant").count()) await dialogue.locator(".suivant").click();
  const reponse = page.waitForResponse((r) => r.url().endsWith("/challenges") && r.request().method() === "POST");
  // Le niveau le plus bas : la carte ★ du choix.
  await expect(dialogue).toContainText(bouton === "Rejouer" ? "un niveau plus difficile" : "Essayons ensemble");
  await dialogue.locator('[data-niveau="1"]').click();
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
  page.on("request", (r) => r.url().endsWith("/position") && enVol.add(r));
  page.on("requestfinished", (r) => enVol.delete(r));
  page.on("requestfailed", (r) => enVol.delete(r));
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
    expect(fin).toMatchObject({ reussie: true, points: 20, bonus: 38 });
    await retour(page);
    await expect(page.locator(".points-total")).toHaveText("★ 58 points");
  });

  await test.step("rater une question : correction, puis les points montent", async () => {
    const fin = await jouer(page, await ouvrirEpreuve(page, "Rejouer"), 1);
    // ★ a été réussi sans faute : maîtrisé, donc 10 % de 17.
    expect(fin.points).toBe(1);
    await retour(page);
    await expect(page.locator(".points-total")).toHaveText(`★ ${58 + fin.points} points`);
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
    // La position part toute seule toutes les huit secondes : on attend qu'elle ait bougé.
    await tenir(page, "ArrowDown", () => expect.poll(() => enfantEnBase().y, { timeout: 30_000 }).toBeGreaterThan(avant.y! + 16));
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

  const lancer = async (clic: () => Promise<unknown>) => {
    const reponse = page.waitForResponse((r) => r.url().endsWith("/challenges") && r.request().method() === "POST");
    await clic();
    return (await reponse).json() as Promise<Challenge>;
  };
  const parler = async () => {
    await page.keyboard.press("Space");
    return ecouter(page);
  };

  await test.step("choisir ★★★ sur une quête : le gain annoncé est bien versé", async () => {
    await entrer(page);
    await reposer(page, 53, 37);
    await expect(page.locator(".invite")).toContainText("Mamie Rose");
    const dialogue = await parler();
    await expect(dialogue.locator('[data-niveau="3"] .gain strong')).toHaveText("420");
    const c = await lancer(() => dialogue.locator('[data-niveau="3"]').click());
    expect(c.niveau).toBe(3);
    const fin = await jouer(page, c);
    expect(fin).toMatchObject({ reussie: true, niveau: 3, points: 120, bonus: 300 });
    await retour(page);
  });

  await test.step("réussir l'examen de calcul et recevoir la pioche", async () => {
    await reposer(page, 35, 44);
    await tenir(page, "ArrowUp", inviteDit(page, "parler à Maître Abaque"));
    const dialogue = await parler();
    await dialogue.getByRole("button", { name: "Passer l'examen" }).click();
    const c = await lancer(() => page.locator(".annonce-examen .commencer").click());
    expect(c).toMatchObject({ domaine: "calcul", total: 8, coeursMax: 3 });
    const fin = await jouer(page, c);
    expect(fin).toMatchObject({ reussie: true, badge: "calcul", outil: "pioche" });
    await expect(page.getByRole("heading", { name: "Badge gagné !" })).toBeVisible();
    await retour(page);
    await tenir(page, "ArrowDown", inviteDit(page, "Maison de Maître Abaque"));
  });

  await test.step("briser le rocher, ouvrir la mine et gagner la tenue", async () => {
    await reposer(page, 13, 12);
    await expect(page.locator(".invite")).toContainText("dégager le passage");
    await page.keyboard.press("Space");
    await tenir(page, "ArrowUp", inviteDit(page, "ouvrir le coffre"));
    const dialogue = await parler();
    const c = await lancer(() => dialogue.locator(".commencer").click());
    expect(c).toMatchObject({ niveau: 3, total: 8 });
    const fin = await jouer(page, c);
    expect(fin.tenue).toBe("NinjaDark");
    await expect(page.locator(".tenue-gagnee")).toContainText("Ninja des profondeurs");
    await retour(page);
    await page.locator(".ouvrir-boutique").click();
    await page.locator('[data-id="skin-NinjaDark"]').getByRole("button", { name: "Porter" }).click();
    await expect(page.locator('[data-id="skin-NinjaDark"]')).toContainText("Tu la portes");
    expect(enfantEnBase().skin).toBe("NinjaDark");
    await page.getByRole("button", { name: "Fermer" }).click();
  });

  await test.step("le parent coupe l'histoire : le jeu s'adapte", async () => {
    await page.getByRole("button", { name: "Sortir" }).click();
    await espaceParent(page);
    await expect(page.locator(".badges-suivi")).toContainText("Nombres et calcul");
    await page.locator('[data-matiere="histoire"]').uncheck();
    await page.getByRole("button", { name: "Enregistrer le programme" }).click();
    await expect(page.locator(".message-programme")).toContainText("enregistré");
    expect(base((db) => db.prepare("SELECT domaine FROM domaines_coupes").all().map((l) => l.domaine))).toEqual(["histoire"]);
    await page.getByRole("button", { name: "Fermer l'espace parent" }).click();
    await entrer(page);
    await expect(page.getByRole("img", { name: "0 cristal sur 3 (1 hors programme)" })).toBeVisible();
    await page.locator(".ouvrir-journal").click();
    await expect(page.locator(".hors-programme summary")).toContainText("Pas à ton programme");
    await page.getByRole("button", { name: "Fermer" }).click();
  });

  expect(erreurs).toEqual([]);
});
