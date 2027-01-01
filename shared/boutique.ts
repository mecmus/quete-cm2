/**
 * Catalogue de la boutique. `sprite` est un dossier de public/assets/heros (tenues) ou public/assets/animaux (compagnons).
 *
 * Échelle des prix, d'après ce que rapporte le barème de shared/points.ts à la première réussite (sans le sans-faute) :
 * - quête courante : 6 questions de difficulté 2 = 6 × 20 = 120, plus le bonus de 100, soit environ 220 points ;
 * - moyenne des 35 quêtes, gardiens compris : environ 250 points, soit près de 8 900 points pour tout finir ;
 * - ensuite, rejouer et s'entraîner rapportent au plus 150 points par jour.
 * D'où : une petite tenue = 1 quête, les plus belles = 5 à 6 quêtes ; 15 minutes d'écran = 2 jours d'entraînement
 * plafonné, et une heure = un peu plus de 4 quêtes (moins cher à la minute que trois fois 15 minutes).
 */
import type { ShopItem } from "./contract";

export type Article = Omit<ShopItem, "possede">;

const tenue = (sprite: string, nom: string, prix: number): Article => ({ id: `skin-${sprite}`, type: "skin", nom, prix, sprite });
const compagnon = (sprite: string, nom: string, prix: number): Article => ({ id: `compagnon-${sprite}`, type: "compagnon", nom, prix, sprite });
const ecran = (minutes: number, prix: number): Article => ({ id: `ecran-${minutes}`, type: "ecran", nom: `${minutes} minutes d'écran`, prix, minutes });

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
