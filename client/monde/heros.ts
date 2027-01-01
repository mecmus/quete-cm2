/** Le héros : son ombre, sa marche et son coup d'épée. Sert dehors comme dedans. */
import type Phaser from "phaser";
import { lignesDe } from "../dom";
import { avancer, type Bloque, COLONNE, type Direction, directionDe } from "./deplacement";

export const VITESSE = 82; // pixels du monde par seconde

export class Heros {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly ombre: Phaser.GameObjects.Image;
  direction: Direction = "bas";
  /** Temps restant du coup en cours : on ne marche pas en frappant. */
  coup = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, public skin: string) {
    this.ombre = scene.add.image(x, y + 7, "ombre");
    this.sprite = scene.add.sprite(x, y, `h-${skin}`, 0);
    this.suivre();
  }

  get x() {
    return this.sprite.x;
  }
  get y() {
    return this.sprite.y;
  }

  placer(x: number, y: number, direction: Direction) {
    this.direction = direction;
    this.sprite.setPosition(x, y).setFrame(COLONNE[direction]);
    this.suivre();
  }

  private suivre() {
    this.sprite.setDepth(this.y);
    this.ombre.setPosition(this.x, this.y + 7).setDepth(this.y - 1);
  }

  /** Avance d'une image. Rend vrai si le héros a bougé. */
  marcher([dx, dy]: [number, number], dt: number, temps: number, bloque: Bloque, vitesse = VITESSE): boolean {
    if (this.coup > 0) {
      this.coup -= dt;
      dx = dy = 0;
    }
    const n = Math.hypot(dx, dy) || 1;
    const pas = (vitesse * dt) / 1000;
    this.direction = directionDe(dx, dy, this.direction);
    const { x, y } = this;
    const apres = avancer(x, y, (dx / n) * pas, (dy / n) * pas, bloque);
    this.sprite.setPosition(apres.x, apres.y);
    const bouge = apres.x !== x || apres.y !== y;
    const col = COLONNE[this.direction];
    const lignes = lignesDe(this.skin);
    const marche = bouge ? (Math.floor(temps / 130) % Math.min(4, lignes)) * 4 + col : col;
    this.sprite.setFrame(this.coup > 0 && lignes > 4 ? 16 + col : marche);
    this.suivre();
    return bouge;
  }
}
