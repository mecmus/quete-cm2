/** Les effets d'un instant : coup d'épée, éclats, flèche, victoire. Discrets ou absents si l'enfant le demande. */
import type Phaser from "phaser";
import { reduit } from "../dom";
import { type Direction, VECTEUR } from "./deplacement";

const ANGLES: Record<Direction, number> = { droite: 0, bas: 90, gauche: 180, haut: -90 };

export function creerAnimations(scene: Phaser.Scene) {
  for (const [cle, fin, vitesse] of [["taille", 3, 18], ["victoire", 5, 12]] as const)
    if (!scene.anims.exists(cle)) scene.anims.create({ key: cle, frames: scene.anims.generateFrameNumbers(cle, { start: 0, end: fin }), frameRate: vitesse });
}

/** L'arme et le sillage du coup. */
export function coupDArme(scene: Phaser.Scene, x: number, y: number, direction: Direction, arme: string) {
  const [vx, vy] = VECTEUR[direction];
  const devant = vy < 0 ? -1 : 1;
  const lame = scene.add.image(x + vx * 10, y + vy * 10 + 2, arme).setAngle(ANGLES[direction] + 90).setDepth(y + devant);
  scene.time.delayedCall(220, () => lame.destroy());
  if (reduit()) return;
  const s = scene.add.sprite(x + vx * 10, y + vy * 10 + 2, "taille").setAngle(ANGLES[direction]).setScale(0.9).setDepth(y + devant * 2).play("taille");
  s.once("animationcomplete", () => s.destroy());
}

export function eclats(scene: Phaser.Scene, x: number, y: number, teinte: number, n = 8) {
  if (reduit()) return;
  for (let i = 0; i < n; i++) {
    const f = scene.add.rectangle(x, y, 3, 3, teinte).setDepth(99999);
    const a = (i * Math.PI * 2) / n;
    scene.tweens.add({ targets: f, x: x + Math.cos(a) * 18, y: y + Math.sin(a) * 18, alpha: 0, duration: 400, onComplete: () => f.destroy() });
  }
}

export function fleche(scene: Phaser.Scene, x: number, y: number, cible: { x: number; y: number }) {
  if (reduit()) return;
  const f = scene.add.image(x, y, "fleche").setDepth(99999).setRotation(Math.atan2(cible.y - y, cible.x - x));
  scene.tweens.add({ targets: f, x: cible.x, y: cible.y, duration: 180, onComplete: () => f.destroy() });
}

/** Une épreuve gagnée : un anneau de lumière et une pluie de confettis autour du héros. */
export function victoire(scene: Phaser.Scene, x: number, y: number) {
  if (reduit()) return;
  const s = scene.add.sprite(x, y, "victoire").setScale(1.6).setDepth(99999).play("victoire");
  s.once("animationcomplete", () => s.destroy());
  [0xffd23f, 0xe8283c, 0x4aa8ff, 0x4fc25a].forEach((teinte, i) => scene.time.delayedCall(i * 130, () => eclats(scene, x + (i - 1.5) * 12, y - 10, teinte)));
}
