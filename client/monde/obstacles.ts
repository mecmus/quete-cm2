/** L'aspect des obstacles qui ferment les lieux secrets : troncs, mur fissuré, rocher et barque. */
import type Phaser from "phaser";
import { TUILE } from "./geo";
import type { Obstacle } from "./lieux";
import { imageModele } from "./rendu";

function peint(scene: Phaser.Scene, o: Obstacle, cle: string, peindre: (g: CanvasRenderingContext2D) => void) {
  const t = document.createElement("canvas");
  t.width = o.w * TUILE;
  t.height = o.h * TUILE;
  peindre(t.getContext("2d")!);
  if (!scene.textures.exists(cle)) scene.textures.addCanvas(cle, t);
  return scene.add.image(o.x * TUILE, o.y * TUILE, cle).setOrigin(0).setDepth((o.y + o.h) * TUILE - 6);
}

/** Deux troncs abattus en travers du passage : l'écorce, et les cernes au bout. */
const troncs = (g: CanvasRenderingContext2D) => {
  const rect = (teinte: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = teinte;
    g.fillRect(x, y, w, h);
  };
  for (const [x, y] of [[2, 1], [0, 17]]) {
    rect("#1a1423", x + 1, y, 28, 14);
    rect("#8a5a34", x + 1, y + 1, 27, 12);
    rect("#b5773f", x + 1, y + 2, 27, 3);
    rect("#5c3a20", x + 1, y + 10, 27, 3);
    for (const [i, j] of [[12, 6], [19, 8], [23, 4], [15, 10]]) rect("#4d2f18", x + i, y + j, 5, 1);
    rect("#1a1423", x, y + 2, 9, 10);
    rect("#1a1423", x + 2, y, 5, 14);
    rect("#f1c27a", x + 1, y + 2, 7, 10);
    rect("#f1c27a", x + 2, y + 1, 5, 12);
    rect("#b5773f", x + 2, y + 4, 5, 6);
    rect("#f1c27a", x + 3, y + 5, 3, 4);
    rect("#8a5a34", x + 4, y + 6, 1, 2);
  }
};

/** Un mur de pierres, fendu de haut en bas : on devine qu'un bon coup suffirait. */
const fissure = (scene: Phaser.Scene) => (g: CanvasRenderingContext2D) => {
  const pierres = scene.textures.get("reliefDetail").getSourceImage() as CanvasImageSource;
  for (const x of [0, 16]) for (const y of [0, 16]) g.drawImage(pierres, TUILE, 5 * TUILE, TUILE, TUILE, x, y, TUILE, TUILE);
  g.fillStyle = "#1a1423";
  for (const [x, y] of [[16, 1], [15, 4], [13, 7], [15, 10], [18, 13], [17, 16], [14, 19], [14, 22], [17, 25], [18, 28], [10, 20], [7, 22], [20, 13], [23, 11]]) g.fillRect(x, y, 3, 3);
};

export function dessinerObstacle(scene: Phaser.Scene, o: Obstacle): Phaser.GameObjects.Image {
  // Les troncs passent devant les feuillages de l'enceinte, pour rester bien visibles.
  if (o.id === "tronc") return peint(scene, o, "troncs", troncs).setDepth((o.y + o.h + 1) * TUILE + 8);
  if (o.id === "mur") return peint(scene, o, "fissure", fissure(scene));
  return imageModele(scene, o.id === "barque" ? "barque" : "bouleBlanche", o.x, o.y);
}
