/** Niveaux, professeurs, badges, outils, trésors et programme du parent, sur ordinateur et sur tablette. */
import { LECONS } from "../server/lecons";
import { expect, type Page, test } from "@playwright/test";
import type { Challenge } from "../shared/contract";
import { agir, COMPTE, ecouter, entrerDansLeJeu, entrerSansRemise, jouerTout, marcher, voirProfesseur } from "./outils";

const erreurs: string[] = [];
test.beforeEach(({ page }) => {
  erreurs.length = 0;
  page.on("pageerror", (e) => erreurs.push(e.message));
  page.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && erreurs.push(m.text()));
});
test.afterEach(() => expect(erreurs).toEqual([]));

const epreuveLancee = async (page: Page, clic: () => Promise<unknown>) => {
  const reponse = page.waitForResponse((r) => r.url().endsWith("/challenges") && r.request().method() === "POST");
  await clic();
  return (await reponse).json() as Promise<Challenge>;
};
const parlerA = async (page: Page, pnj: string) => {
  await page.evaluate((p) => window.__quete.devant(p), pnj);
  await expect(page.locator(".invite")).toBeVisible();
  await agir(page);
  return ecouter(page);
};
const retour = (page: Page) => page.getByRole("button", { name: "Retourner dans le monde" }).click();

test("choix du niveau : gains, coeurs, bilan et invitation au niveau au-dessus", async ({ page }) => {
  await entrerDansLeJeu(page);
  const dialogue = await parlerA(page, "OldMan");
  await expect(dialogue.locator(".niveau .gain strong")).toHaveText(["58", "165", "420"]);
  await expect(dialogue.locator(".meilleur")).toContainText("pas encore réussie");
  const c = await epreuveLancee(page, () => dialogue.locator('[data-niveau="1"]').click());
  expect(c).toMatchObject({ niveau: 1, coeursMax: 3 });
  await expect(page.getByRole("img", { name: "Niveau facile" })).toBeVisible();
  await expect(page.getByRole("img", { name: "3 coeurs sur 3" })).toBeVisible();
  await jouerTout(page, c);
  await expect(page.locator(".niveau-joue")).toHaveText("★");
  await expect(page.locator(".bilan .points")).toHaveText("+20");
  await expect(page.locator(".bilan .bonus")).toHaveText("+38");
  await expect(page.locator(".defi")).toContainText("★★ Moyen");
  const suivant = await epreuveLancee(page, () => page.getByRole("button", { name: "Essayer ★★" }).click());
  expect(suivant.niveau).toBe(2);
});

test("un niveau maîtrisé le dit, avec le petit gain ; tout maîtrisé, on propose une autre quête", async ({ page }) => {
  await entrerDansLeJeu(page);
  const jouer = async (niveau: number) => {
    const dialogue = await parlerA(page, "OldMan");
    await jouerTout(page, await epreuveLancee(page, () => dialogue.locator(`[data-niveau="${niveau}"]`).click()));
  };
  await jouer(1);
  await expect(page.locator(".bilan .maitrise")).toHaveText("✓ Niveau ★ Facile maîtrisé, bravo !");
  await retour(page);

  let dialogue = await parlerA(page, "OldMan");
  await expect(dialogue.locator(".replique")).toContainText("un niveau plus difficile");
  await expect(dialogue.locator(".niveau .gain strong")).toHaveText(["2", "127", "383"]);
  await expect(dialogue.locator('[data-niveau="1"] .deja')).toHaveText("✓ Maîtrisé");
  await expect(dialogue.locator(".niveau .maitrise")).toHaveCount(1);
  await page.keyboard.press("Escape");

  // Le niveau le plus haut, sans faute : les trois sont maîtrisés.
  await jouer(3);
  await expect(page.locator(".bilan .maitrise")).toContainText("D'autres quêtes t'attendent");
  await retour(page);
  dialogue = await parlerA(page, "OldMan");
  await expect(dialogue.locator(".replique")).toContainText("D'autres quêtes t'attendent");
  await expect(dialogue.locator(".niveau .maitrise")).toHaveCount(3);
  await expect(dialogue.locator(".niveau .gain strong")).toHaveText(["2", "5", "12"]);
});

test("un gardien n'a qu'un niveau : pas de choix, mais le gain est affiché", async ({ page }) => {
  await entrerDansLeJeu(page);
  await page.request.post("/__test/reussir", { data: { quetes: ["foret-bibliotheque", "foret-herbier", "foret-pont", "foret-echos"] } });
  await entrerSansRemise(page);
  const dialogue = await parlerA(page, "GiantBamboo");
  await expect(dialogue.locator(".niveau")).toHaveCount(0);
  await expect(dialogue.locator(".gain-seul")).toContainText("jusqu'à 308 points");
});

test("la leçon : une fiche par page, puis l'annonce de l'examen", async ({ page }) => {
  const total = LECONS.conjugaison.length;
  await entrerDansLeJeu(page);
  const dialogue = await voirProfesseur(page, "conjugaison", "Maître Verbo");
  await dialogue.getByRole("button", { name: "Écouter la leçon" }).click();
  const lecon = page.getByRole("dialog", { name: "Leçon : Conjugaison" });
  await expect(lecon.locator(".avance")).toHaveText(`Fiche 1 sur ${total}`);
  await expect(lecon.locator(".fiche-lecon .regle")).toBeVisible();
  await expect(lecon.locator(".fiche-lecon .exemples li").first()).toBeVisible();
  for (let i = 2; i <= total; i++) {
    await lecon.getByRole("button", { name: "Fiche suivante" }).click();
    await expect(lecon.locator(".avance")).toHaveText(`Fiche ${i} sur ${total}`);
  }
  await lecon.getByRole("button", { name: "Passer l'examen" }).click();
  const annonce = page.getByRole("dialog", { name: "Examen : Conjugaison" });
  await expect(annonce).toContainText("8 questions");
  await expect(annonce).toContainText("Une erreur au plus");
  await expect(annonce).toContainText("la hache du bûcheron");
});

async function passerExamen(page: Page, domaine: string, nom: string, fautes: number) {
  const dialogue = await voirProfesseur(page, domaine, nom);
  await dialogue.getByRole("button", { name: "Passer l'examen" }).click();
  const c = await epreuveLancee(page, () => page.locator(".annonce-examen .commencer").click());
  expect(c).toMatchObject({ domaine, total: 8 });
  return jouerTout(page, c, fautes);
}

test("examen réussi : la fête, le badge, et l'outil qui ouvre la mine et son trésor", async ({ page }) => {
  await entrerDansLeJeu(page);
  const r = await passerExamen(page, "calcul", "Maître Abaque", 1);
  expect(r.fin).toMatchObject({ badge: "calcul", outil: "pioche" });
  await expect(page.getByRole("heading", { name: "Badge gagné !" })).toBeVisible();
  await expect(page.locator(".badge-gagne")).toContainText("Nombres et calcul");
  await expect(page.locator(".outil-nouveau")).toContainText("La pioche du mineur");
  await expect(page.locator(".usage")).toContainText("montagne");
  await retour(page);

  await page.locator(".ouvrir-badges").click();
  const panneau = page.getByRole("dialog", { name: "Badges et outils" });
  await expect(panneau.locator(".liste-badges li")).toHaveCount(8);
  await expect(panneau.locator('[data-domaine="calcul"]')).toContainText("Badge gagné");
  await panneau.getByRole("button", { name: "Fermer" }).click();

  // On sort de la maison ; sans recharger, le rocher cède et le coffre est au bout.
  await marcher(page, "bas", () => expect.poll(() => page.evaluate(() => window.__quete.lieu() ?? "dehors")).toBe("dehors"));
  await page.evaluate(() => window.__quete.aller(13, 12));
  await expect(page.locator(".invite")).toContainText("dégager le passage");
  await agir(page);
  await expect(page.locator(".invite")).toBeHidden();
  await page.evaluate(() => window.__quete.aller(13, 5));
  await expect(page.locator(".invite")).toContainText("ouvrir le coffre");
  await agir(page);
  const dialogue = await ecouter(page);
  await expect(dialogue.locator(".gain-seul")).toContainText("★★★");
  const c = await epreuveLancee(page, () => dialogue.locator(".commencer").click());
  const fin = await jouerTout(page, c);
  expect(fin.fin?.tenue).toBe("NinjaDark");
  await expect(page.locator(".tenue-gagnee")).toContainText("Ninja des profondeurs");
  await retour(page);

  await page.locator(".ouvrir-boutique").click();
  const article = page.locator('[data-id="skin-NinjaDark"]');
  await expect(article).toContainText("Trésor gagné");
  await article.getByRole("button", { name: "Porter" }).click();
  await expect(article).toContainText("Tu la portes");
});

test("examen sans badge : encouragement et retour à la leçon", async ({ page }) => {
  await entrerDansLeJeu(page);
  const r = await passerExamen(page, "conjugaison", "Maître Verbo", 2);
  expect(r.fin).toMatchObject({ reussie: true });
  expect(r.fin?.badge).toBeUndefined();
  await expect(page.getByRole("heading", { name: "Presque le badge !" })).toBeVisible();
  await page.getByRole("button", { name: "Revoir la leçon" }).click();
  await expect(page.getByRole("dialog", { name: "Leçon : Conjugaison" })).toBeVisible();
});

async function reglerProgramme(page: Page, regler: () => Promise<unknown>) {
  await page.getByRole("button", { name: "Sortir" }).click();
  await page.getByRole("button", { name: "Espace parent" }).click();
  // Le mode parent reste ouvert dix minutes : le code n'est demandé qu'une fois.
  const code = page.getByLabel("Code parent");
  await expect(code.or(page.locator(".programme"))).toBeVisible();
  if (await code.count()) {
    await code.fill(COMPTE.pin);
    await page.getByRole("button", { name: "Ouvrir l'espace parent" }).click();
  }
  await regler();
  await page.getByRole("button", { name: "Enregistrer le programme" }).click();
  await expect(page.locator(".message-programme")).toContainText("enregistré");
  await page.getByRole("button", { name: "Fermer l'espace parent" }).click();
  await page.getByRole("button", { name: "Léa" }).click();
  await page.waitForFunction(() => window.__quete.pret);
}

test("le parent règle les matières : le jeu s'adapte aussitôt", async ({ page }) => {
  await entrerDansLeJeu(page);
  await reglerProgramme(page, async () => {
    const histoire = page.locator('[data-matiere="histoire"]');
    await histoire.uncheck();
    await page.locator('[data-domaine="grammaire"]').uncheck();
    expect(await page.locator('[data-matiere="francais"]').evaluate((c: HTMLInputElement) => c.indeterminate)).toBe(true);
  });
  await expect(page.getByRole("img", { name: "0 cristal sur 3 (1 hors programme)" })).toBeVisible();

  await page.locator(".ouvrir-journal").click();
  const journal = page.getByRole("dialog", { name: "Journal des quêtes" });
  await expect(journal.getByRole("heading", { name: /Les ruines/ })).toHaveCount(0);
  await journal.getByText("Pas à ton programme en ce moment").click();
  await expect(journal.locator('.hors-programme [data-quete="ruines-gardien"]')).toBeVisible();
  await journal.getByRole("button", { name: "Fermer" }).click();

  const noble = await parlerA(page, "Noble");
  await expect(noble).toContainText("Va voir les autres habitants");
  await expect(noble.locator(".commencer")).toHaveCount(0);
  await page.keyboard.press("Escape");

  const professeur = await voirProfesseur(page, "histoire", "Archiviste Chronos");
  await expect(professeur.getByRole("button", { name: "Examen hors programme" })).toBeDisabled();
  await expect(professeur.getByRole("button", { name: "Écouter la leçon" })).toBeEnabled();
});

test("au moins un domaine : l'enregistrement est refusé sinon", async ({ page }) => {
  await entrerDansLeJeu(page);
  await page.getByRole("button", { name: "Sortir" }).click();
  await page.getByRole("button", { name: "Espace parent" }).click();
  await page.getByLabel("Code parent").fill(COMPTE.pin);
  await page.getByRole("button", { name: "Ouvrir l'espace parent" }).click();
  for (const m of ["francais", "maths", "histoire", "anglais"]) await page.locator(`[data-matiere="${m}"]`).uncheck();
  await page.getByRole("button", { name: "Enregistrer le programme" }).click();
  await expect(page.locator(".message-programme")).toHaveText("Gardez au moins un domaine.");
});

test("sur 360 px : le menu et les niveaux tiennent, avec des cibles de 44 px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await entrerDansLeJeu(page);
  /** Les boutons qui sortent de l'écran, sont trop petits ou dont le contenu déborde. */
  const fautifs = (selecteur: string) => page.locator(selecteur).evaluateAll((boutons) => boutons.flatMap((b) => {
    const r = b.getBoundingClientRect();
    return r.left < 0 || r.right > innerWidth || r.width < 44 || r.height < 44 || b.scrollWidth > b.clientWidth ? [`${b.textContent} ${Math.round(r.left)}-${Math.round(r.right)}x${Math.round(r.height)}`] : [];
  }));
  expect(await fautifs(".hud button")).toEqual([]);
  await parlerA(page, "OldMan");
  expect(await fautifs("button.niveau")).toEqual([]);
});
