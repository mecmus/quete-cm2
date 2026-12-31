/** Règles pures des épreuves, sans DOM : elles se testent seules. */

/** Temps à passer sur une dalle avant qu'elle compte. */
export const DUREE_DALLE = 1200;
export type Jauge = { dalle: number | null; temps: number; valide: number | null };
export const JAUGE_VIDE: Jauge = { dalle: null, temps: 0, valide: null };

/** La jauge monte tant que le héros reste sur la même dalle ; en sortir la remet à zéro. */
export function avancerJauge(j: Jauge, dalle: number | null, delta: number): Jauge {
  if (j.valide !== null) return j;
  if (dalle === null) return JAUGE_VIDE;
  const temps = dalle === j.dalle ? j.temps + delta : delta;
  return { dalle, temps, valide: temps >= DUREE_DALLE ? dalle : null };
}

/** Numérateur du point gradué le plus proche d'une position entre 0 et 1 sur la demi-droite. */
export const pointProche = (ratio: number, den: number, max: number) => Math.round(Math.min(1, Math.max(0, ratio)) * den * max);

/** Toucher une pierre libre la pose à la suite ; toucher la dernière posée la reprend. */
export function poserPierre(ordre: string[], id: string): string[] {
  if (!ordre.includes(id)) return [...ordre, id];
  return ordre[ordre.length - 1] === id ? ordre.slice(0, -1) : ordre;
}

export const basculer = (liste: number[], i: number) => (liste.includes(i) ? liste.filter((x) => x !== i) : [...liste, i].sort((a, b) => a - b));

/** Touches du pavé d'un cadenas. */
export const PAVE: Record<"nombre" | "fraction", string[]> = {
  nombre: ["7", "8", "9", "4", "5", "6", "1", "2", "3", ",", "0", "⌫"],
  fraction: ["7", "8", "9", "4", "5", "6", "1", "2", "3", "/", "0", "⌫"],
};
export const taper = (texte: string, touche: string) => (touche === "⌫" ? texte.slice(0, -1) : (texte + touche).slice(0, 40));
