/** Les mises en scène autres que les dalles : duel, coffre, grenouille, mots, gué. */
import type { Zone } from "../../shared/contract";
import { attendre, caseSprite, h, lignesDe, perso, sprite } from "../dom";
import { BOSS } from "../monde/boss";
import { son } from "../son";
import { grenouille, mots, ordre, saisieDe, texte } from "./saisies";
import type { Contexte, FabriqueMise, Mise } from "./types";

const ADVERSAIRES: Record<Zone, [string, string]> = {
  village: ["Slime", "le limon gluant"], foret: ["Mushroom", "le champignon grognon"], montagne: ["Spirit", "l'esprit des neiges"], ruines: ["Skull", "le crâne farceur"], port: ["Octopus", "la pieuvre rieuse"],
};

/** Héros à gauche, adversaire à droite. Les points de vie de l'adversaire sont les questions restantes. */
export const duel: FabriqueMise = (c) => {
  const heros = perso(c.skin, 4, 3);
  let ennemi: HTMLElement, nom: string;
  if (c.gardien) {
    const [w, ht, n] = BOSS[c.gardien];
    const echelle = Math.max(1, Math.floor(130 / ht));
    ennemi = sprite(`/assets/boss/${c.gardien}/Idle.png`, w, ht, n, 1, echelle, "boss");
    ennemi.style.setProperty("--images", String(n));
    ennemi.style.setProperty("--bande", `-${w * n * echelle}px`);
    nom = "le gardien";
  } else {
    const [cle, n] = ADVERSAIRES[c.zone];
    ennemi = sprite(`/assets/monstres/${cle}/Sprite.png`, 16, 16, 4, 4, 4);
    caseSprite(ennemi, 2, 0);
    nom = n;
  }
  const annonce = h("p", { class: "annonce", role: "status" }, `Une bonne réponse, et tu touches ${nom} !`);
  const champ = saisieDe(c.question, "Frapper !", (a) => {
    champ.figer();
    c.repondre(a);
  });
  const scene = h("div", { class: `ring ${c.zone}` }, h("div", { class: "combattant allie" }, heros), h("div", { class: "combattant ennemi" }, ennemi));
  return {
    el: h("div", { class: "mise duel" }, scene, annonce, champ.el),
    focus: champ.focus,
    async reagir(correct) {
      son(correct ? "Sword" : "Hit");
      scene.classList.add(correct ? "frappe" : "riposte");
      caseSprite(heros, 3, correct && lignesDe(c.skin) > 4 ? 4 : 0);
      annonce.textContent = correct ? `Touché ! Tu fais reculer ${nom}.` : `${nom[0].toUpperCase()}${nom.slice(1)} t'a touché.`;
      await attendre(700);
    },
  };
};

export const coffre: FabriqueMise = (c) => {
  const q = c.question as Contexte<"saisie">["question"];
  const cadenas = h("div", { class: "cadenas", "aria-hidden": "true" }, h("div", { class: "anse" }), h("div", { class: "serrure" }));
  const annonce = h("p", { class: "annonce", role: "status" }, "Écris la réponse pour ouvrir le cadenas.");
  const champ = texte(q, "Ouvrir le cadenas", (a) => {
    champ.figer();
    c.repondre(a);
  });
  return {
    el: h("div", { class: "mise coffre" }, h("div", { class: "coffre-dessin" }, cadenas), annonce, champ.el),
    focus: champ.focus,
    async reagir(correct) {
      son(correct ? "Secret1" : "Cancel");
      cadenas.classList.add(correct ? "ouvert" : "bloque");
      annonce.textContent = correct ? "Clic ! Le cadenas s'ouvre." : "Le cadenas reste fermé.";
      await attendre(700);
    },
  };
};

export const scenGrenouille: FabriqueMise = (c) => {
  const champ = grenouille(c.question as Contexte<"droite">["question"], "Valider le saut", (a) => {
    champ.figer();
    c.repondre(a);
  });
  return {
    el: h("div", { class: "mise etang" }, champ.el),
    focus: champ.focus,
    async reagir(correct) {
      son(correct ? "Success1" : "Cancel");
      champ.sauter(correct);
      await attendre(700);
    },
  };
};

export const gravure: FabriqueMise = (c) => {
  const champ = mots(c.question as Contexte<"mots">["question"], "Valider les mots", (a) => {
    champ.figer();
    c.repondre(a);
  });
  const el = h("div", { class: "mise ecorce" }, champ.el);
  return {
    el,
    focus: champ.focus,
    async reagir(correct) {
      son(correct ? "Success1" : "Cancel");
      el.classList.add(correct ? "juste" : "faux");
      await attendre(500);
    },
  };
};

export const gue: FabriqueMise = (c): Mise => {
  const champ = ordre(c.question as Contexte<"ordre">["question"], "Traverser !", (a) => {
    champ.figer();
    c.repondre(a);
  }, perso(c.skin, 3, 3));
  return {
    el: h("div", { class: "mise gue" }, champ.el),
    focus: champ.focus,
    async reagir(correct) {
      son(correct ? "Success1" : "Hit");
      champ.traverser(correct);
      await attendre(900);
    },
  };
};
