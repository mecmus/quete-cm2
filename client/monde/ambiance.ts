/** Dans l'air de chaque région : pétales, feuilles, neige, poussière ou embruns. */
import type Phaser from "phaser";
import type { Zone } from "../../shared/contract";
import { reduit } from "../dom";

type Air = { cle: string; images: number; vx: number; vy: number; teinte?: number; alpha: number };
const AIRS: Record<Zone, Air> = {
  village: { cle: "petale", images: 6, vx: 9, vy: 8, alpha: 0.9 },
  foret: { cle: "feuille", images: 6, vx: 6, vy: 13, alpha: 0.95 },
  montagne: { cle: "neige", images: 7, vx: 5, vy: 18, alpha: 0.95 },
  ruines: { cle: "neige", images: 2, vx: 26, vy: 2, teinte: 0xc8864a, alpha: 0.7 },
  port: { cle: "neige", images: 3, vx: -20, vy: -4, teinte: 0xe8fbff, alpha: 0.8 },
};
const NOMBRE = 22;

export class Ambiance {
  private flocons: Phaser.GameObjects.Image[] = [];
  private air: Air = AIRS.village;

  constructor(scene: Phaser.Scene) {
    if (reduit()) return;
    for (let i = 0; i < NOMBRE; i++) this.flocons.push(scene.add.image(-100, -100, this.air.cle, 0).setDepth(99995));
  }

  region(z: Zone) {
    this.air = AIRS[z];
    this.flocons.forEach((f, i) => {
      f.setTexture(this.air.cle, i % this.air.images).setAlpha(this.air.alpha);
      if (this.air.teinte) f.setTint(this.air.teinte);
      else f.clearTint();
    });
  }

  bouger(temps: number, dt: number, vue: Phaser.Geom.Rectangle) {
    const s = dt / 1000;
    this.flocons.forEach((f, i) => {
      f.x += (this.air.vx + Math.sin(temps / 500 + i) * 8) * s;
      f.y += this.air.vy * (0.7 + (i % 5) * 0.15) * s;
      // Sorti de l'écran : il revient de l'autre côté.
      if (f.x < vue.x - 8 || f.x > vue.right + 8 || f.y < vue.y - 8 || f.y > vue.bottom + 8) {
        const dedans = f.x > -50;
        f.x = vue.x + (dedans ? (f.x - vue.x + vue.width) % vue.width : ((i * 67) % NOMBRE) * (vue.width / NOMBRE));
        f.y = vue.y + (dedans ? (f.y - vue.y + vue.height) % vue.height : ((i * 131) % NOMBRE) * (vue.height / NOMBRE));
      }
    });
  }
}
