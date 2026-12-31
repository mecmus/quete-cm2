/** Arène : le héros marche sur la dalle de sa réponse et y reste le temps que la jauge se remplisse. */
import { bouton, caseSprite, h, lignesDe, perso } from "../dom";
import { COLONNE, type Direction, directionDe } from "../monde/deplacement";
import { directionDeTouche } from "../monde/entrees";
import { son } from "../son";
import { avancerJauge, DUREE_DALLE, JAUGE_VIDE } from "./logique";
import type { Contexte, Mise } from "./types";

const VITESSE = 260; // pixels d'écran par seconde

export function dalles(c: Contexte): Mise {
  const q = c.question as Contexte<"choix">["question"];
  const heros = perso(c.skin, 3);
  heros.classList.add("marcheur");
  let x = 0, y = 0, direction: Direction = "bas", jauge = JAUGE_VIDE, fini = false, place = false;
  let but: { x: number; y: number } | undefined;
  const appuyees = new Set<Direction>();

  const tuiles = q.choix.map((texte, i) =>
    bouton("", () => aller(i), { class: "dalle", "data-choix": texte }));
  tuiles.forEach((t, i) => t.append(
    h("span", { class: "lettre", "aria-hidden": "true" }, "ABCD"[i]),
    h("span", { class: "texte" }, q.choix[i]),
    h("span", { class: "jauge", "aria-hidden": "true" }, h("span", {})),
  ));
  const aide = h("p", { class: "aide", role: "status" }, "Marche sur une dalle et reste dessus. Flèches, ou touche la dalle.");
  const arene = h("div", { class: `arene n${q.choix.length}` }, ...tuiles, heros);

  /** Point où le héros s'arrête : en bas de la dalle, sous le texte. */
  function aller(i: number) {
    if (fini) return;
    const t = tuiles[i];
    but = { x: t.offsetLeft + t.offsetWidth / 2, y: t.offsetTop + t.offsetHeight - 30 };
  }
  arene.addEventListener("pointerdown", (e) => {
    if (fini || (e.target as HTMLElement).closest(".dalle")) return;
    const r = arene.getBoundingClientRect();
    but = { x: e.clientX - r.left, y: e.clientY - r.top };
  });

  const el = h("div", { class: "mise dalles" }, arene, aide);
  const appui = (e: KeyboardEvent) => {
    const d = directionDeTouche(e.key);
    if (!d || fini || !el.closest("dialog")?.contains(document.activeElement)) return;
    appuyees.add(d);
    but = undefined;
    e.preventDefault();
  };
  const relache = (e: KeyboardEvent) => {
    const d = directionDeTouche(e.key);
    if (d) appuyees.delete(d);
  };
  addEventListener("keydown", appui);
  addEventListener("keyup", relache);

  /** Départ au centre, entre les dalles. */
  function replacer() {
    x = arene.clientWidth / 2;
    y = arene.clientHeight / 2;
  }

  let avant = performance.now();
  let image = requestAnimationFrame(function boucle(temps) {
    image = requestAnimationFrame(boucle);
    const dt = Math.min(temps - avant, 50);
    avant = temps;
    // Fenêtre retirée d'office (session perdue) : on arrête tout.
    if (place && !arene.isConnected) return detacher();
    if (!arene.clientWidth) return;
    if (!place) {
      replacer();
      place = true;
    }
    // Une fenêtre par-dessus (quitter, coupure) suspend la jauge.
    if (document.querySelectorAll("dialog[open]").length > 1) return appuyees.clear();
    let dx = Number(appuyees.has("droite")) - Number(appuyees.has("gauche"));
    let dy = Number(appuyees.has("bas")) - Number(appuyees.has("haut"));
    if (but && !dx && !dy) {
      const d = Math.hypot(but.x - x, but.y - y);
      if (d < 6) but = undefined;
      else [dx, dy] = [(but.x - x) / d, (but.y - y) / d];
    }
    const pas = (VITESSE * dt) / 1000;
    const bouge = !fini && (dx || dy);
    if (bouge) {
      x = Math.min(arene.clientWidth - 24, Math.max(24, x + dx * pas));
      y = Math.min(arene.clientHeight - 24, Math.max(24, y + dy * pas));
      direction = directionDe(dx, dy, direction);
    }
    heros.style.translate = `${x - 24}px ${y - 24}px`;
    caseSprite(heros, COLONNE[direction], bouge ? Math.floor(temps / 130) % Math.min(4, lignesDe(c.skin)) : 0);

    // En route vers une autre dalle, celles que l'on traverse ne comptent pas.
    const dessus = but ? null : tuiles.findIndex((t) => x > t.offsetLeft && x < t.offsetLeft + t.offsetWidth && y > t.offsetTop && y < t.offsetTop + t.offsetHeight);
    jauge = avancerJauge(jauge, dessus === null || dessus < 0 ? null : dessus, dt);
    tuiles.forEach((t, i) => {
      const ici = jauge.dalle === i;
      t.classList.toggle("dessus", ici);
      (t.querySelector(".jauge > span") as HTMLElement).style.width = ici ? `${Math.min(100, (100 * jauge.temps) / DUREE_DALLE)}%` : "0";
    });
    if (jauge.valide !== null && !fini) {
      fini = true;
      son("Accept");
      c.repondre(q.choix[jauge.valide]);
    }
  });

  function detacher() {
    cancelAnimationFrame(image);
    removeEventListener("keydown", appui);
    removeEventListener("keyup", relache);
  }

  return {
    el,
    focus: () => tuiles[0]?.focus({ preventScroll: true }),
    async reagir(correct) {
      const t = tuiles[jauge.valide ?? 0];
      t.classList.add(correct ? "juste" : "faux");
      heros.classList.add(correct ? "joie" : "secoue");
      aide.textContent = correct ? "Bonne dalle !" : "Ce n'était pas cette dalle.";
    },
    detacher,
  };
}
