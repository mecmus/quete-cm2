/**
 * Catalogue de la boutique. `sprite` est un dossier de public/assets/heros (tenues) ou public/assets/animaux (compagnons).
 *
 * Les prix n'ont pas changé en 0.2 alors que le barème a monté : une quête de 6 questions rapporte environ 110 points
 * en ★, 300 en ★★ et 760 en ★★★ à la première réussite (sans le sans-faute) ; ensuite, rejouer rapporte au plus
 * 150 points par jour. La limite d'écran hebdomadaire réglée par le parent protège contre l'excès.
 */
import type { ShopItem } from "./contract";

export type Article = Omit<ShopItem, "possede">;

const tenue = (sprite: string, nom: string, prix: number): Article => ({ id: `skin-${sprite}`, type: "skin", nom, prix, sprite });
const compagnon = (sprite: string, nom: string, prix: number): Article => ({ id: `compagnon-${sprite}`, type: "compagnon", nom, prix, sprite });
const ecran = (minutes: number, prix: number): Article => ({ id: `ecran-${minutes}`, type: "ecran", nom: `${minutes} minutes d'écran`, prix, minutes });

/** Tenues des trésors : elles se gagnent, aucune n'est à vendre. */
export const TENUES_EXCLUSIVES: Article[] = [
  tenue("Master", "Maître des bois", 0),
  tenue("NinjaDark", "Ninja des profondeurs", 0),
  tenue("Sultan", "Sultan des ruines", 0),
  tenue("NinjaYellow", "Ninja de l'île au trésor", 0),
];

/** Les tenues à 0 point appartiennent à tout le monde dès la création. */
export const ARTICLES: Article[] = [
  tenue("Boy", "Jeune aventurier", 0),
  tenue("Woman", "Jeune aventurière", 0),
  tenue("Child", "Petit explorateur", 0),
  tenue("Villager", "Villageois", 200),
  tenue("Eskimo", "Explorateur des neiges", 300),
  tenue("Hunter", "Garde forestier", 350),
  tenue("Cavegirl", "Fille des cavernes", 400),
  tenue("Monk", "Moine sage", 450),
  tenue("NinjaGreen", "Ninja vert", 500),
  tenue("NinjaBlue", "Ninja bleu", 500),
  tenue("NinjaRed", "Ninja rouge", 600),
  tenue("MaskFrog", "Masque de grenouille", 700),
  tenue("LionBoy", "Enfant lion", 800),
  tenue("Princess", "Princesse", 900),
  tenue("Knight", "Chevalier", 1000),
  tenue("SamuraiBlue", "Samouraï bleu", 1100),
  tenue("RobotGreen", "Robot vert", 1200),
  tenue("KnightGold", "Chevalier d'or", 1500),

  compagnon("Chicken", "Poulette", 300),
  compagnon("Frog", "Grenouille", 400),
  compagnon("Cat", "Chat", 600),
  compagnon("Dog", "Chien", 600),
  compagnon("Parrot", "Perroquet", 900),
  compagnon("Racoon", "Raton laveur", 1200),

  ecran(15, 300),
  ecran(30, 550),
  ecran(60, 1000),
];

export const TENUES_DE_DEPART = ARTICLES.filter((a) => a.type === "skin" && a.prix === 0).map((a) => a.sprite!);
