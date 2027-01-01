/** Gestes communs aux tests de bout en bout. */
import { expect, type Page } from "@playwright/test";
import type { Answer, Challenge, PublicQuestion } from "../shared/contract";
import { COMPTE } from "./compte";

export { COMPTE };
export type Acces = { pret: boolean; etat(): { points: number; enfant: { id: string; skin: string }; quetes: { id: string; statut: string }[] }; position(): { x: number; y: number }; buissons(): number; devant(pnj: string, ecart?: number): void; aller(x: number, y: number): void; lieu(): string | undefined; porte(domaine: string): void; outils(o: string[]): void };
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

/** Va voir un personnage et lance son épreuve. Rend l'épreuve telle que le serveur l'a envoyée. */
export async function commencer(page: Page, pnj: string): Promise<Challenge> {
  await page.evaluate((p) => window.__quete.devant(p), pnj);
  await expect(page.locator(".invite")).toBeVisible();
  await agir(page);
  const dialogue = page.locator("dialog.dialogue");
  while (await dialogue.locator(".suivant").count()) await dialogue.locator(".suivant").click();
  const reponse = page.waitForResponse((r) => r.url().endsWith("/challenges") && r.request().method() === "POST");
  await dialogue.locator(".commencer").click();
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
