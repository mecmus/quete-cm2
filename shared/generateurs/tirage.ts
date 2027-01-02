/** Ce que rendent les générateurs de la 0.3 ; `moteur.ts` en fait des questions à choix ou à écrire. */
import type { Difficulte, Visuel } from "../contract";
import type { Rng } from "./calcul";

export type Tirage = {
  consigne: string; enonce: string; visuel?: Visuel; explication: string; cours: string;
  reponse: string;
  /** Liste complète des choix, la bonne réponse comprise. Sinon elle se construit avec `pieges`. */
  choix?: string[];
  /** Erreurs typiques d'élève. */
  pieges?: string[];
  /** Faux : la réponse se choisit, elle ne s'écrit pas. */
  saisie?: false;
  clavier?: "nombre" | "texte";
  check?: (s: string) => boolean;
};
export type Generateur = (d: Difficulte, r: Rng) => Tirage;

export const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
export const pick = <T,>(r: Rng, xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
export const melange = <T,>(r: Rng, xs: readonly T[]) => xs.map((x) => [r(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
export const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
