/** Une question avec chaque visuel de données, sur ordinateur et sur un téléphone de 360 px de large. */
import { expect, test } from "@playwright/test";
import { bonneReponse, commencer, entrerDansLeJeu, repondre } from "./outils";

const VISUELS = ["tableau", "barres", "courbe", "circulaire"];
const ECRANS = [["ordinateur", 1280, 800], ["téléphone", 360, 740]] as const;

for (const [ecran, width, height] of ECRANS)
  for (const type of VISUELS)
    test(`${type} sur ${ecran} : lisible, décrit, et la question se joue`, async ({ page }, info) => {
      test.skip(info.project.name !== "ordinateur", "La taille de l'écran est fixée ici.");
      await page.setViewportSize({ width, height });
      await entrerDansLeJeu(page);
      await page.request.post("/__test/visuel", { data: { type } });
      const c = await commencer(page, "NinjaEskimo");
      expect(c.question.visuel?.type).toBe(type);

      const dessin = page.locator(`dialog.epreuve .graphique svg.${type}`);
      await expect(dessin).toBeVisible();
      await expect(dessin).toHaveAttribute("role", "img");
      await expect(dessin).toHaveAttribute("aria-label", /.{20,}/);
      await expect(page.locator(".graphique figcaption")).toHaveText((c.question.visuel as { titre: string }).titre);
      const mesures = await dessin.evaluate((s: SVGSVGElement) => {
        const cadre = s.getBoundingClientRect(), echelle = cadre.width / s.viewBox.baseVal.width;
        const textes = [...s.querySelectorAll("text")];
        return {
          plusPetit: Math.min(...textes.map((t) => parseFloat(getComputedStyle(t).fontSize) * echelle)),
          // aucun texte ne sort du dessin
          dehors: textes.filter((t) => { const r = t.getBoundingClientRect(); return r.left < cadre.left - 1 || r.right > cadre.right + 1; }).map((t) => t.textContent),
          deborde: cadre.right > innerWidth || cadre.left < 0,
        };
      });
      expect(mesures.plusPetit).toBeGreaterThanOrEqual(16);
      expect(mesures.dehors).toEqual([]);
      expect(mesures.deborde).toBe(false);

      await repondre(page, c.question, await bonneReponse(page, c.id));
      await expect(page.locator(".correction")).toContainText("Bravo");
    });
