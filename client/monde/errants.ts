/** Les monstres qui errent : les toucher lance un entraînement, sauf si une arme les fait fuir. */
import type Phaser from "phaser";
import type { Zone } from "../../shared/contract";
import { reduit } from "../dom";
import { type Carte, TUILE } from "./carte";
import { avancer, type Bloque } from "./deplacement";

export const MONSTRES: Record<Exclude<Zone, "village">, string[]> = {
  foret: ["Mushroom", "Snake", "Owl"], montagne: ["Slime", "Spirit", "Mole"], ruines: ["Skull", "Snake", "Mole"], port: ["Octopus", "KappaGreen", "Slime2"],
};
type Monstre = { s: Phaser.GameObjects.Sprite; ombre: Phaser.GameObjects.Image; zone: Zone; ox: number; oy: number; dx: number; dy: number; change: number; retour: number };

export class Errants {
  private liste: Monstre[] = [];
  private repit = 0;

  constructor(private readonly scene: Phaser.Scene, carte: Carte) {
    for (const { zone, x, y } of carte.monstres) {
      if (zone === "village") continue;
      const noms = MONSTRES[zone];
      const cle = `m-${noms[this.liste.length % noms.length]}`;
      if (!scene.anims.exists(cle)) scene.anims.create({ key: cle, frames: scene.anims.generateFrameNumbers(cle, { frames: [0, 4, 8, 12] }), frameRate: 6, repeat: -1 });
      const px = x * TUILE + 8, py = y * TUILE + 8;
      const s = scene.add.sprite(px, py, cle, 0);
      if (!reduit()) s.play(cle);
      this.liste.push({ s, ombre: scene.add.image(px, py + 7, "ombre"), zone, ox: px, oy: py, dx: 0, dy: 0, change: 0, retour: 0 });
    }
  }

  /** Laisse le temps de s'éloigner après un retour dans le monde. */
  treve(ms: number) {
    this.repit = ms;
  }

  private cacher(m: Monstre) {
    m.s.setVisible(false);
    m.ombre.setVisible(false);
    m.retour = this.scene.time.now + 60000;
  }

  /** Fait fuir le premier monstre qui répond à `vise`. Rend sa position. */
  chasser(vise: (x: number, y: number) => boolean): { x: number; y: number } | undefined {
    const m = this.liste.find((x) => x.s.visible && vise(x.s.x, x.s.y));
    if (!m) return;
    this.cacher(m);
    return { x: m.s.x, y: m.s.y };
  }

  bouger(temps: number, dt: number, bloque: Bloque, hero: { x: number; y: number }, touche: (z: Zone) => void) {
    this.repit -= dt;
    for (const m of this.liste) {
      if (!m.s.visible) {
        if (temps < m.retour) continue;
        m.s.setVisible(true).setPosition(m.ox, m.oy);
        m.ombre.setVisible(true);
      }
      if (temps > m.change) {
        const loin = Math.hypot(m.s.x - m.ox, m.s.y - m.oy) > 40;
        const a = loin ? Math.atan2(m.oy - m.s.y, m.ox - m.s.x) : Math.random() * Math.PI * 2;
        const repos = !loin && Math.random() < 0.3;
        m.dx = repos ? 0 : Math.cos(a);
        m.dy = repos ? 0 : Math.sin(a);
        m.change = temps + 800 + Math.random() * 1400;
      }
      const p = avancer(m.s.x, m.s.y, (m.dx * 22 * dt) / 1000, (m.dy * 22 * dt) / 1000, bloque);
      m.s.setPosition(p.x, p.y).setDepth(p.y);
      m.ombre.setPosition(p.x, p.y + 7).setDepth(p.y - 1);
      if (this.repit <= 0 && Math.hypot(p.x - hero.x, p.y - hero.y) < 11) {
        this.cacher(m);
        this.repit = 4000;
        touche(m.zone);
      }
    }
  }
}
