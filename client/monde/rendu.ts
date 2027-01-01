/** Tout ce qui se tient debout sur la carte, et ce qui bouge doucement : eau, drapeaux, fleurs, fumée. */
import Phaser from "phaser";
import { reduit } from "../dom";
import { type Carte, grain, H, idx, L, SOL, TUILE } from "./carte";
import { CHEMINEES, FONTAINE, SECRETS } from "./lieux";
import { enseigne, fontaine, onde } from "./pixels";
import { type Modele, MODELES, type NomModele } from "./tuiles";

export function imageModele(scene: Phaser.Scene, nom: NomModele, x: number, y: number, dx = 0, dy = 0) {
  const m: Modele = MODELES[nom];
  const tex = scene.textures.get(m.planche);
  if (!tex.has(nom)) tex.add(nom, 0, m.c * TUILE, m.r * TUILE, m.w * TUILE, m.h * TUILE);
  const pied = m.solide ? m.solide[1] + m.solide[3] : m.h;
  return scene.add.image(x * TUILE + dx, y * TUILE + dy, m.planche, nom).setOrigin(0).setDepth((y + pied) * TUILE + dy - 6);
}

function animer(scene: Phaser.Scene, cle: string, debut: number, fin: number, frameRate: number) {
  const nom = `${cle}-${debut}`;
  if (!scene.anims.exists(nom)) scene.anims.create({ key: nom, frames: scene.anims.generateFrameNumbers(cle, { start: debut, end: fin }), frameRate, repeat: -1 });
  return nom;
}

const DRAPEAUX: [string, number, number][] = [
  ["drapeau", 43, 33], ["drapeau", 53, 33], ["drapeau-jaune", 43, 40], ["drapeau-jaune", 53, 40], ["drapeau", 46, 24], ["drapeau", 50, 24],
  ["drapeau-jaune", 46, 63], ["drapeau", 48, 63], ["drapeau-jaune", 63, 62], ["drapeau", 74, 59], ["drapeau", 82, 58], ["drapeau", 91, 58],
];
const TORCHES: [number, number][] = [[82, 57], [91, 57], [10, 4], [18, 4]];

/** Rend les images du décor, à montrer seulement près de la caméra. */
export function poserDecor(scene: Phaser.Scene, carte: Carte): Phaser.GameObjects.Image[] {
  const images: Phaser.GameObjects.Image[] = [];
  for (const o of carte.objets) {
    const m: Modele = MODELES[o.nom];
    if (m.solide || m.h > 1) images.push(imageModele(scene, o.nom, o.x, o.y, o.dx, o.dy));
  }

  for (const m of carte.maisons) {
    const cle = `enseigne-${m.domaine}`;
    if (!scene.textures.exists(cle)) scene.textures.addCanvas(cle, enseigne(m.domaine));
    scene.add.image(m.porte.x * TUILE + 8, m.porte.y * TUILE - 5, cle).setDepth((m.porte.y + 1) * TUILE);
  }

  const calme = reduit();
  // La fontaine et les rides de l'eau sont dessinées ici : quatre images chacune.
  for (const [cle, dessin, w, h] of [["fontaine", fontaine, 48, 40], ["ondes", onde, 16, 16]] as const) {
    if (scene.textures.exists(cle)) continue;
    const tex = scene.textures.addCanvas(cle, dessin())!;
    for (let i = 0; i < 4; i++) tex.add(i, 0, i * w, 0, w, h);
  }
  const anime = (x: number, y: number, cle: string, debut: number, fin: number, vitesse: number, depth: number) => {
    const s = scene.add.sprite(x, y, cle, debut).setDepth(depth);
    if (!calme) s.play({ key: animer(scene, cle, debut, fin, vitesse), startFrame: Math.floor(grain(x, y) * (fin - debut + 1)) });
    return s;
  };
  anime(FONTAINE.x * TUILE + 24, FONTAINE.y * TUILE + 12, "fontaine", 0, 3, 7, (FONTAINE.y + FONTAINE.h) * TUILE - 6);
  for (const [cle, x, y] of DRAPEAUX) anime(x * TUILE + 8, y * TUILE + 6, cle, 0, 3, 7, y * TUILE + 10);
  for (const [x, y] of TORCHES) anime(x * TUILE + 8, y * TUILE + 6, "feu", 0, 7, 10, y * TUILE + 12).setScale(1.2);

  // Les reflets sur l'eau et les fleurs qui se balancent : peu nombreux, pris au hasard fixe.
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++) {
      const s = carte.sols[idx(x, y)];
      const plein = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([i, j]) => carte.sols[idx(Math.max(0, Math.min(L - 1, x + i)), Math.max(0, Math.min(H - 1, y + j)))] === s);
      const v = grain(x + 7, y + 3);
      if (s === SOL.eau && plein && v < 0.14) images.push(anime(x * TUILE + 8, y * TUILE + 8, "ondes", 0, 3, 3, -5));
      else if (s === SOL.herbe && !carte.murs[idx(x, y)] && x > 31 && x < 65 && y > 23 && y < 48 && v < 0.035) images.push(anime(x * TUILE + 8, y * TUILE + 8, "plante", 0, 3, 3, -5));
    }

  if (!calme)
    for (const [cx, cy] of CHEMINEES)
      for (let i = 0; i < 3; i++) {
        const f = scene.add.sprite(cx * TUILE, cy * TUILE, "fumee", 1).setDepth(99990).setAlpha(0).setScale(0.35);
        scene.tweens.add({
          targets: f, y: cy * TUILE - 22, x: cx * TUILE + 7, scale: 0.65, duration: 2700, delay: i * 900, repeat: -1,
          onUpdate: (t) => f.setAlpha(Math.sin(t.progress * Math.PI) * 0.75).setFrame(1 + Math.floor(t.progress * 4)),
        });
      }
  return images;
}

/** Les coffres au trésor, fermés tant que rien n'est gagné. */
export const coffreDe = (scene: Phaser.Scene, pnj: string) => {
  const s = SECRETS.find((x) => x.tresor === pnj)!;
  return scene.add.sprite(s.coffre.x * TUILE + 8, s.coffre.y * TUILE + 8, "coffre", 0).setDepth(s.coffre.y * TUILE + 8);
};
