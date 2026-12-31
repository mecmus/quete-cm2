/** Clavier et commandes tactiles du monde. Rien ne bouge tant qu'une fenêtre est ouverte. */
import { bouton, h, modaleOuverte } from "../dom";
import type { Direction } from "./deplacement";

const TOUCHES: Record<string, Direction> = {
  arrowup: "haut", arrowdown: "bas", arrowleft: "gauche", arrowright: "droite",
  z: "haut", w: "haut", s: "bas", q: "gauche", a: "gauche", d: "droite",
};

export const directionDeTouche = (key: string): Direction | undefined => TOUCHES[key.toLowerCase()];

export type Entrees = { vecteur(): [number, number]; vider(): void; detacher(): void; commandes: HTMLElement };

export function creerEntrees(agir: () => void): Entrees {
  const clavier = new Set<Direction>();
  const tactile = new Set<Direction>();
  const vider = () => {
    clavier.clear();
    tactile.clear();
  };

  const appui = (e: KeyboardEvent) => {
    if (modaleOuverte() || e.ctrlKey || e.metaKey || e.altKey) return;
    const d = directionDeTouche(e.key);
    if (d) {
      clavier.add(d);
      e.preventDefault();
      return;
    }
    // Entrée ou Espace sur un bouton de l'interface : c'est le bouton qui agit.
    if ((e.key === " " || e.key === "Enter") && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      if (!e.repeat) agir();
    }
  };
  const relache = (e: KeyboardEvent) => {
    const d = directionDeTouche(e.key);
    if (d) clavier.delete(d);
  };
  addEventListener("keydown", appui);
  addEventListener("keyup", relache);
  addEventListener("blur", vider);

  // Croix tactile : le doigt peut glisser d'une flèche à l'autre.
  const fleches: [Direction, string, string][] = [["haut", "▲", "Monter"], ["gauche", "◀", "Aller à gauche"], ["droite", "▶", "Aller à droite"], ["bas", "▼", "Descendre"]];
  const croix = h("div", { class: "croix", role: "group", "aria-label": "Se déplacer" },
    ...fleches.map(([d, signe, nom]) => h("button", { type: "button", class: `fleche ${d}`, "data-dir": d, "aria-label": nom }, signe)));
  const doigt = (e: PointerEvent) => {
    tactile.clear();
    const d = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.dataset.dir as Direction | undefined;
    if (d) tactile.add(d);
  };
  croix.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    croix.setPointerCapture(e.pointerId);
    doigt(e);
  });
  croix.addEventListener("pointermove", (e) => croix.hasPointerCapture(e.pointerId) && doigt(e));
  for (const fin of ["pointerup", "pointercancel", "lostpointercapture"]) croix.addEventListener(fin, () => tactile.clear());
  croix.addEventListener("contextmenu", (e) => e.preventDefault());

  const action = bouton("Agir", () => agir(), { class: "agir" });
  const commandes = h("div", { class: "commandes" }, croix, action);

  return {
    commandes,
    vider,
    vecteur() {
      if (modaleOuverte()) {
        vider();
        return [0, 0];
      }
      const a = (d: Direction) => Number(clavier.has(d) || tactile.has(d));
      return [a("droite") - a("gauche"), a("bas") - a("haut")];
    },
    detacher() {
      removeEventListener("keydown", appui);
      removeEventListener("keyup", relache);
      removeEventListener("blur", vider);
    },
  };
}
