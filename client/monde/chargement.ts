/** Chargement des images du monde et des salles, fait une fois par la première scène. */
import type Phaser from "phaser";
import { BOSS } from "./boss";
import type { Carte } from "./carte";
import { MONSTRES } from "./errants";
import { PROFESSEURS } from "../../shared/professeurs";
import { FICHIERS } from "./tuiles";

export function chargerHeros(scene: Phaser.Scene, cle: string) {
  if (!scene.textures.exists(`h-${cle}`)) scene.load.spritesheet(`h-${cle}`, `/assets/heros/${cle}/SpriteSheet.png`, { frameWidth: 16, frameHeight: 16 });
}
export function chargerAnimal(scene: Phaser.Scene, cle: string) {
  if (!scene.textures.exists(`a-${cle}`)) scene.load.spritesheet(`a-${cle}`, `/assets/animaux/${cle}/SpriteSheet.png`, { frameWidth: 16, frameHeight: 16 });
}

export function chargerMonde(scene: Phaser.Scene, carte: Carte) {
  const feuille = (cle: string, chemin: string, frameWidth: number, frameHeight: number) => scene.load.spritesheet(cle, `/assets/${chemin}.png`, { frameWidth, frameHeight });
  for (const [cle, fichier] of Object.entries(FICHIERS)) scene.load.image(cle, `/assets/${fichier}.png`);
  for (const p of carte.personnages) {
    if (p.boss) feuille(p.pnj, `boss/${p.pnj}/Idle`, BOSS[p.pnj][0], BOSS[p.pnj][1]);
    else if (!p.coffre) chargerHeros(scene, p.pnj);
  }
  for (const p of PROFESSEURS) chargerHeros(scene, p.sprite);
  for (const nom of new Set(Object.values(MONSTRES).flat())) feuille(`m-${nom}`, `monstres/${nom}/Sprite`, 16, 16);
  feuille("coffre", "decor/Coffre", 16, 16);
  feuille("drapeau", "decor/FlagRed16x16", 16, 16);
  feuille("drapeau-jaune", "decor/FlagYellow16x16", 16, 16);
  feuille("plante", "decor/Plante", 16, 16);
  feuille("feu", "fx/Fire", 12, 12);
  feuille("fumee", "fx/Fumee", 32, 32);
  feuille("taille", "fx/Taille", 32, 32);
  feuille("victoire", "fx/Victoire", 32, 32);
  feuille("feuille", "fx/Leaf", 12, 7);
  feuille("petale", "fx/LeafPink", 12, 7);
  feuille("neige", "fx/Snow", 8, 8);
  scene.load.image("ombre", "/assets/ui/Shadow.png");
  scene.load.image("fleche", "/assets/fx/Fleche.png");
  for (const arme of ["AxeTool", "Pickaxe", "Hammer", "BigSword"]) scene.load.image(arme, `/assets/fx/${arme}.png`);
  scene.load.image("epee", "/assets/fx/Epee.png");
}
