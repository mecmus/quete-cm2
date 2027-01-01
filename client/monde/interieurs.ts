/** Les huit salles des professeurs. Données pures : elles se testent sans Phaser. */
import type { Domaine } from "../../shared/professeurs";
import type { Point } from "./geo";
import type { Objet } from "./pixels";

export const SALLE = { w: 13, h: 10 };
export const ENTREE: Point = { x: 6, y: 8 };
export const SORTIE: Point = { x: 6, y: 9 };
export const PROF: Point = { x: 6, y: 3 };

type Meuble = { planche: "element" | "house"; c: number; r: number; w: number; h: number; solide: boolean };
const m = (c: number, r: number, w: number, h: number, solide = true, planche: Meuble["planche"] = "element"): Meuble => ({ planche, c, r, w, h, solide });

export const MEUBLES = {
  livres: m(3, 7, 1, 2), etagere: m(4, 7, 1, 2), bibliotheque: m(8, 7, 2, 2), rayons: m(10, 7, 2, 2), commode: m(1, 7, 1, 2), buffet: m(6, 7, 2, 2),
  plante: m(0, 7, 1, 2), vase: m(0, 10, 1, 1), chaudron: m(5, 1, 1, 1), marmite: m(4, 1, 1, 1), jarre: m(6, 1, 1, 1), bol: m(8, 1, 1, 1),
  tonneau: m(1, 0, 1, 1), caisse: m(3, 1, 1, 1), stele: m(4, 2, 1, 1), tablette: m(5, 2, 1, 1), filet: m(11, 2, 3, 2),
  banniere: m(9, 9, 2, 1, false), fanion: m(7, 9, 1, 1, false), affiche: m(11, 1, 3, 1, false),
  colonne: m(0, 15, 1, 3, true, "house"), statue: m(3, 15, 2, 2, true, "house"),
} satisfies Record<string, Meuble>;

export type NomMeuble = keyof typeof MEUBLES | Objet;
/** Taille au sol, en cases, des objets dessinés à la main ; les autres pendent au mur. */
export const AU_SOL: Partial<Record<Objet, [number, number]>> = { horloge: [1, 2], lunette: [2, 2], globe: [1, 2], barre: [2, 2], table: [3, 2] };

export type Salle = {
  nom: string;
  /** Case de sol dans TilesetInteriorFloor, ou plancher de bateau. */
  sol: [number, number] | "plancher";
  mur: string;
  meubles: [NomMeuble, number, number][];
};

export const SALLES: Record<Domaine, Salle> = {
  conjugaison: {
    nom: "L'observatoire du temps", sol: [12, 1], mur: "#3f4b80",
    meubles: [["horloge", 1, 1], ["horloge", 11, 1], ["tableau", 5, 0], ["lunette", 9, 2], ["globe", 2, 2], ["bibliotheque", 1, 6], ["vase", 11, 8], ["globe", 11, 6], ["fanion", 3, 0], ["fanion", 9, 0]],
  },
  orthographe: {
    nom: "Le cabinet d'écriture", sol: [1, 1], mur: "#7d3a52",
    meubles: [["bibliotheque", 1, 1], ["bibliotheque", 10, 1], ["tableau", 5, 0], ["banniere", 3, 0], ["banniere", 8, 0], ["table", 1, 5], ["table", 9, 5], ["plante", 1, 7], ["plante", 11, 7]],
  },
  calcul: {
    nom: "L'atelier des nombres", sol: [1, 13], mur: "#6b5136",
    meubles: [["boulier", 2, 0], ["boulier", 9, 0], ["tableau", 5, 0], ["buffet", 1, 2], ["etagere", 10, 1], ["commode", 11, 1], ["table", 1, 6], ["table", 9, 6], ["caisse", 11, 8], ["caisse", 10, 8], ["caisse", 11, 7], ["tonneau", 1, 8], ["tonneau", 2, 8]],
  },
  geometrie: {
    nom: "Le bureau de l'arpenteur", sol: [12, 7], mur: "#2f6152",
    meubles: [["tableau", 2, 0], ["tableau", 8, 0], ["affiche", 5, 0], ["lunette", 1, 3], ["globe", 11, 2], ["rayons", 1, 1], ["commode", 11, 5], ["table", 8, 6], ["caisse", 1, 8], ["stele", 11, 8], ["vase", 2, 6]],
  },
  grammaire: {
    nom: "La bibliothèque de la forêt", sol: [1, 7], mur: "#3c5e34",
    meubles: [["bibliotheque", 1, 1], ["bibliotheque", 3, 1], ["bibliotheque", 8, 1], ["bibliotheque", 10, 1], ["rayons", 1, 5], ["livres", 3, 5], ["bibliotheque", 9, 5], ["livres", 11, 5], ["plante", 1, 7], ["plante", 11, 7], ["fanion", 6, 0]],
  },
  fractions: {
    nom: "La cuisine des parts égales", sol: [1, 1], mur: "#a14a2c",
    meubles: [["buffet", 1, 1], ["buffet", 10, 1], ["tableau", 5, 0], ["chaudron", 3, 2], ["marmite", 9, 2], ["table", 1, 5], ["table", 9, 5], ["jarre", 1, 8], ["jarre", 2, 8], ["tonneau", 11, 8], ["caisse", 10, 8], ["jarre", 11, 7], ["fanion", 3, 0], ["fanion", 9, 0]],
  },
  histoire: {
    nom: "La salle des archives", sol: [12, 13], mur: "#6d5238",
    meubles: [["rayons", 1, 1], ["rayons", 10, 1], ["statue", 3, 1], ["statue", 8, 1], ["affiche", 5, 0], ["colonne", 2, 4], ["colonne", 10, 4], ["stele", 1, 6], ["tablette", 1, 8], ["tablette", 11, 6], ["caisse", 11, 8], ["vase", 10, 8]],
  },
  anglais: {
    nom: "La cabine du capitaine", sol: "plancher", mur: "#7a4e2c",
    meubles: [["hublot", 2, 0], ["hublot", 4, 0], ["hublot", 8, 0], ["hublot", 10, 0], ["tableau", 5, 0], ["barre", 9, 2], ["globe", 2, 2], ["filet", 1, 5], ["tonneau", 11, 8], ["tonneau", 11, 7], ["tonneau", 10, 8], ["caisse", 1, 8], ["caisse", 2, 8], ["table", 8, 6]],
  },
};

const meuble = (nom: NomMeuble) => (nom in MEUBLES ? MEUBLES[nom as keyof typeof MEUBLES] : undefined);

/** Cases où l'on ne passe pas : les murs, le bas des meubles et le professeur. */
export function mursSalle(domaine: Domaine): (x: number, y: number) => boolean {
  const pris = new Set<string>([`${PROF.x},${PROF.y}`]);
  for (const [nom, x, y] of SALLES[domaine].meubles) {
    const e = meuble(nom);
    const taille = e ? (e.solide ? [e.w, e.h] : undefined) : AU_SOL[nom as Objet];
    if (!taille) continue;
    // On passe derrière le haut d'un meuble : seules ses rangées basses bloquent.
    for (let j = Math.max(0, taille[1] - (e?.planche === "house" || e === MEUBLES.filet ? 1 : taille[1])); j < taille[1]; j++)
      for (let i = 0; i < taille[0]; i++) pris.add(`${x + i},${y + j}`);
  }
  return (x, y) => !(x === SORTIE.x && y === SORTIE.y) && (x < 1 || y < 2 || x > SALLE.w - 2 || y > SALLE.h - 2 || pris.has(`${x},${y}`));
}
