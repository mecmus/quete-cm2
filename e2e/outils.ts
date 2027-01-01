/** Gestes communs aux tests de bout en bout. */
import { expect, type Page } from "@playwright/test";
import type { Answer, AnswerResult, Challenge, PublicQuestion } from "../shared/contract";
import { COMPTE } from "./compte";

export { COMPTE };
export type Acces = { pret: boolean; etat(): { points: number; enfant: { id: string; skin: string }; quetes: { id: string; statut: string }[]; badges: string[]; outils: string[]; skins: string[] }; position(): { x: number; y: number }; buissons(): number; devant(pnj: string, ecart?: number): void; aller(x: number, y: number): void; lieu(): string | undefined; porte(domaine: string): void; outils(o: string[]): void };
declare global {
  interface Window {
    __quete: Acces;
  }
}

async function remplir(page: Page) {
  await page.goto("/");
  await page.getByLabel("Identifiant de la famille").fill(COMPTE.login);
  await page.getByLabel("Mot de passe").fill(COMPTE.password);
  await page.getByRole("button", { name: "Entrer dans le jeu" }).click();
}

export async function seConnecter(page: Page) {
  await page.request.post("/__test/reset");
  await remplir(page);
}

async function choisirLea(page: Page) {
  await page.getByRole("button", { name: "Léa" }).click();
  await page.waitForFunction(() => window.__quete.pret);
}

export async function entrerDansLeJeu(page: Page) {
  await seConnecter(page);
  await choisirLea(page);
}

/** Recharge la partie en gardant ce que le serveur sait déjà (la session aussi). */
export async function entrerSansRemise(page: Page) {
  await page.goto("/");
  await choisirLea(page);
}

export const tactile = (page: Page) => page.evaluate(() => matchMedia("(pointer: coarse)").matches);

/** Garde le doigt posé sur un élément jusqu'à ce que `jusqua` soit rempli : une durée fixe ne suffit pas sur une machine lente. */
export async function maintenir(page: Page, nom: string, jusqua: () => Promise<unknown>) {
  const b = (await page.getByRole("button", { name: nom }).boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
  await jusqua();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

export async function agir(page: Page) {
  if (await tactile(page)) await page.getByRole("button", { name: "Agir" }).tap();
  else await page.keyboard.press("Space");
}

/** Déroule les répliques jusqu'à la dernière. */
export async function ecouter(page: Page) {
  const dialogue = page.locator("dialog.dialogue");
  while (await dialogue.locator(".suivant").count()) await dialogue.locator(".suivant").click();
  return dialogue;
}

/** Va voir un personnage et lance son épreuve au niveau voulu. Rend l'épreuve telle que le serveur l'a envoyée. */
export async function commencer(page: Page, pnj: string, niveau = 2): Promise<Challenge> {
  await page.evaluate((p) => window.__quete.devant(p), pnj);
  await expect(page.locator(".invite")).toBeVisible();
  await agir(page);
  const dialogue = await ecouter(page);
  const reponse = page.waitForResponse((r) => r.url().endsWith("/challenges") && r.request().method() === "POST");
  // Gardiens et trésors n'ont qu'un niveau : un seul bouton.
  const voulu = dialogue.locator(`.commencer[data-niveau="${niveau}"]`);
  await ((await voulu.count()) ? voulu : dialogue.locator(".commencer").first()).click();
  return (await reponse).json() as Promise<Challenge>;
}

export async function bonneReponse(page: Page, cid: string): Promise<Answer> {
  const r = await page.request.get(`/__test/reponse/${cid}`);
  return ((await r.json()) as { reponse: Answer }).reponse;
}

export function mauvaiseReponse(q: PublicQuestion, juste: Answer): Answer {
  if (q.format === "choix") return q.choix.find((c) => c !== juste)!;
  if (q.format === "saisie") return q.clavier === "texte" ? "zzz" : "987654";
  if (q.format === "droite") return juste === "0" ? "1" : "0";
  if (q.format === "mots") return [q.mots.findIndex((_, i) => !(juste as number[]).includes(i))];
  return [...(juste as string[])].reverse();
}

/** Répond avec les gestes de l'enfant, puis attend la correction. */
export async function repondre(page: Page, q: PublicQuestion, a: Answer) {
  const e = page.locator("dialog.epreuve");
  await expect(e).toHaveAttribute("data-format", q.format);
  if (q.format === "choix") {
    if (await e.locator(".dalle").count()) await e.locator(`.dalle[data-choix=${JSON.stringify(a)}]`).click();
    else {
      await e.getByRole("button", { name: String(a), exact: true }).click();
      await e.locator(".valider").click();
    }
  } else if (q.format === "saisie") {
    await e.getByLabel("Ta réponse").fill(String(a));
    await e.locator(".valider").click();
  } else if (q.format === "droite") {
    for (let i = 0; i < Number(a); i++) await e.locator(".avancer").click();
    await e.locator(".valider").click();
  } else if (q.format === "mots") {
    for (const i of a as number[]) await e.locator(`.mot[data-i="${i}"]`).click();
    await e.locator(".valider").click();
  } else {
    for (const id of a as string[]) await e.locator(`.pierre[data-id="${id}"]`).click();
    await e.locator(".valider").click();
  }
  await expect(e.locator(".correction")).toBeVisible();
}

/** Répond à toute l'épreuve, les `fautes` premières réponses étant fausses. Rend le dernier résultat du serveur. */
export async function jouerTout(page: Page, c: Challenge, fautes = 0): Promise<AnswerResult> {
  let question = c.question;
  for (let tour = 0; tour < 30; tour++) {
    const juste = await bonneReponse(page, c.id);
    const attente = page.waitForResponse((r) => r.url().endsWith("/answer"));
    await repondre(page, question, tour < fautes ? mauvaiseReponse(question, juste) : juste);
    const r = (await (await attente).json()) as AnswerResult;
    await page.locator("dialog.epreuve .continuer").click();
    if (!r.suivante) return r;
    question = r.suivante.question;
  }
  throw new Error("L'épreuve ne finit pas.");
}

/** Marche avec la flèche du clavier ou la croix tactile, jusqu'à ce que `jusqua` soit rempli. */
export async function marcher(page: Page, sens: "haut" | "bas", jusqua: () => Promise<unknown>) {
  if (await tactile(page)) return maintenir(page, sens === "haut" ? "Monter" : "Descendre", jusqua);
  const touche = sens === "haut" ? "ArrowUp" : "ArrowDown";
  await page.keyboard.down(touche);
  await jusqua();
  await page.keyboard.up(touche);
}

/** Entre chez le professeur et lui parle : rend sa fenêtre, à la dernière réplique. */
export async function voirProfesseur(page: Page, domaine: string, nom: string) {
  await page.evaluate((d) => window.__quete.porte(d), domaine);
  await marcher(page, "haut", () => expect.poll(() => page.evaluate(() => window.__quete.lieu())).toBe(domaine));
  await marcher(page, "haut", () => expect(page.locator(".invite")).toContainText(`parler à ${nom}`));
  await agir(page);
  return ecouter(page);
}
