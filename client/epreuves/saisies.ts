/**
 * Un champ de réponse par format. Partagé par le duel et les autres mises en scène.
 * Rien n'est envoyé avant le bouton de validation.
 */
import type { Answer, PublicQuestion } from "../../shared/contract";
import { animal, bouton, h, reduit } from "../dom";
import { son } from "../son";
import { basculer, PAVE, pointProche, poserPierre, taper } from "./logique";
import { abscisse, droite, LONGUEUR, MARGE } from "./visuels";

type Q<F extends PublicQuestion["format"]> = Extract<PublicQuestion, { format: F }>;
export type Saisie = {
  el: HTMLElement;
  focus(): void;
  /** Appelé après validation : plus rien ne bouge. */
  figer(): void;
};

function valideur(libelle: string, action: () => void) {
  return bouton(libelle, action, { class: "principal valider" });
}
const figer = (el: HTMLElement) => () => el.querySelectorAll<HTMLButtonElement | HTMLInputElement>("button, input").forEach((b) => (b.disabled = true));

export function choix(q: Q<"choix">, libelle: string, envoyer: (a: Answer) => void): Saisie {
  let choisi: string | undefined;
  const ok = valideur(libelle, () => choisi !== undefined && envoyer(choisi));
  ok.disabled = true;
  const options = q.choix.map((c) =>
    bouton(c, (e) => {
      choisi = c;
      for (const o of options) o.setAttribute("aria-pressed", String(o === e.currentTarget));
      ok.disabled = false;
      son("Menu1");
    }, { class: "option", "aria-pressed": "false" }));
  const el = h("div", { class: "saisie choix" }, h("div", { class: "options" }, ...options), ok);
  return { el, focus: () => options[0]?.focus(), figer: figer(el) };
}

export function texte(q: Q<"saisie">, libelle: string, envoyer: (a: Answer) => void): Saisie {
  const pave = q.clavier === "texte" ? undefined : PAVE[q.clavier];
  const tactile = matchMedia("(pointer: coarse)").matches;
  const champ = h("input", { class: "champ", type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-label": "Ta réponse", maxlength: 40, inputmode: pave && tactile ? "none" : "text" });
  const ok = valideur(libelle, () => champ.value.trim() && envoyer(champ.value.trim()));
  ok.disabled = true;
  const maj = () => (ok.disabled = !champ.value.trim());
  champ.addEventListener("input", maj);
  champ.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      ok.click();
    }
  });
  const touches = pave && h("div", { class: "pave" }, ...pave.map((t) =>
    bouton(t, () => {
      champ.value = taper(champ.value, t);
      son("Menu1");
      maj();
    }, { "aria-label": t === "⌫" ? "Effacer" : t })));
  const el = h("div", { class: "saisie texte" }, h("div", { class: "ligne" }, champ, q.unite && h("span", { class: "unite" }, q.unite)), touches, ok);
  return { el, focus: () => champ.focus(), figer: figer(el) };
}

/** La grenouille sur la demi-droite graduée. */
export function grenouille(q: Q<"droite">, libelle: string, envoyer: (a: Answer) => void): Saisie & { sauter(correct: boolean): void } {
  const { den, max } = q;
  let k = 0;
  const dessin = droite(den, max);
  const bete = animal("Frog", 3);
  const ou = h("p", { class: "ou", role: "status" });
  const piste = h("div", { class: "piste", tabindex: 0, role: "slider", "aria-label": "Place de la grenouille. Flèches gauche et droite pour sauter.", "aria-valuemin": 0, "aria-valuemax": den * max }, bete);
  piste.append(dessin);
  const aller = (n: number) => {
    k = Math.min(den * max, Math.max(0, n));
    bete.style.left = `${(abscisse(k, den, max) / 600) * 100}%`;
    piste.setAttribute("aria-valuenow", String(k));
    const phrase = k === 0 ? "La grenouille est sur 0." : `La grenouille est à ${k} petit${k > 1 ? "s" : ""} saut${k > 1 ? "s" : ""} de 0.`;
    piste.setAttribute("aria-valuetext", phrase);
    ou.textContent = phrase;
    if (!reduit()) bete.animate([{ translate: "0 0" }, { translate: "0 -14px" }, { translate: "0 0" }], 220);
  };
  const bond = (n: number) => {
    aller(n);
    son("Jump");
  };
  dessin.addEventListener("pointerdown", (e) => {
    const r = dessin.getBoundingClientRect();
    const x = ((e as PointerEvent).clientX - r.left) / r.width;
    bond(pointProche((x * 600 - MARGE) / LONGUEUR, den, max));
  });
  const ok = valideur(libelle, () => envoyer(String(k)));
  piste.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") bond(k + (e.key === "ArrowLeft" ? -1 : 1));
    else if (e.key === "Enter" || e.key === " ") ok.click();
    else return;
    e.preventDefault();
  });
  const el = h("div", { class: "saisie grenouille" }, piste, ou,
    h("div", { class: "rangee" }, bouton("◀ Reculer", () => bond(k - 1), { class: "reculer" }), bouton("Avancer ▶", () => bond(k + 1), { class: "avancer" })), ok);
  aller(0);
  return {
    el,
    focus: () => piste.focus(),
    figer: figer(el),
    sauter(correct) {
      bete.classList.add(correct ? "joie" : "plouf");
    },
  };
}

export function mots(q: Q<"mots">, libelle: string, envoyer: (a: Answer) => void): Saisie {
  let pris: number[] = [];
  const ok = valideur(libelle, () => pris.length && envoyer(pris));
  ok.disabled = true;
  const pierres = q.mots.map((m, i) =>
    bouton(m, (e) => {
      pris = basculer(pris, i);
      (e.currentTarget as HTMLElement).setAttribute("aria-pressed", String(pris.includes(i)));
      ok.disabled = !pris.length;
      son("Menu1");
    }, { class: "mot", "aria-pressed": "false", "data-i": i }));
  const el = h("div", { class: "saisie mots" }, h("div", { class: "gravure", role: "group", "aria-label": "Phrase gravée : touche les mots" }, ...pierres), ok);
  return { el, focus: () => pierres[0]?.focus(), figer: figer(el) };
}

/** Le gué : on pose les pierres dans l'ordre, le héros saute de l'une à l'autre. */
export function ordre(q: Q<"ordre">, libelle: string, envoyer: (a: Answer) => void, heros?: HTMLElement): Saisie & { traverser(correct: boolean): void } {
  let choisis: string[] = [];
  const ok = valideur(libelle, () => choisis.length === q.items.length && envoyer(choisis));
  const depart = h("div", { class: "rive depart" }, heros ?? "", h("span", {}, "Départ"));
  const arrivee = h("div", { class: "rive arrivee" }, h("span", {}, "Arrivée"));
  const chemin = h("p", { class: "chemin", role: "status" });
  const pierres = q.items.map((it) =>
    bouton("", () => {
      const avant = choisis.length;
      choisis = poserPierre(choisis, it.id);
      if (choisis.length !== avant) son("Jump");
      maj();
    }, { class: "pierre", "data-id": it.id }));
  const maj = () => {
    q.items.forEach((it, i) => {
      const rang = choisis.indexOf(it.id);
      pierres[i].replaceChildren(h("span", { class: "rang", "aria-hidden": "true" }, rang < 0 ? "" : String(rang + 1)), h("span", { class: "libelle" }, it.texte));
      pierres[i].setAttribute("aria-pressed", String(rang >= 0));
      pierres[i].setAttribute("aria-label", rang < 0 ? it.texte : `${it.texte}, pierre numéro ${rang + 1}`);
    });
    if (heros) {
      const dernier = choisis.at(-1);
      (dernier ? pierres[q.items.findIndex((x) => x.id === dernier)] : depart).prepend(heros);
    }
    chemin.textContent = choisis.length ? `Ton chemin : ${choisis.map((id) => q.items.find((x) => x.id === id)!.texte).join(" → ")}` : "Touche la première pierre.";
    ok.disabled = choisis.length !== q.items.length;
  };
  const reprendre = bouton("Reprendre la dernière pierre", () => {
    choisis = choisis.slice(0, -1);
    maj();
  });
  maj();
  const el = h("div", { class: "saisie ordre" }, h("div", { class: "riviere" }, depart, h("div", { class: "pierres" }, ...pierres), arrivee), chemin, h("div", { class: "rangee" }, reprendre, ok));
  return {
    el,
    focus: () => pierres[0]?.focus(),
    figer: figer(el),
    traverser(correct) {
      if (!heros) return;
      if (correct) arrivee.prepend(heros);
      heros.classList.add(correct ? "joie" : "plouf");
    },
  };
}

export function saisieDe(q: PublicQuestion, libelle: string, envoyer: (a: Answer) => void): Saisie {
  switch (q.format) {
    case "choix": return choix(q, libelle, envoyer);
    case "saisie": return texte(q, libelle, envoyer);
    case "droite": return grenouille(q, libelle, envoyer);
    case "mots": return mots(q, libelle, envoyer);
    case "ordre": return ordre(q, libelle, envoyer);
  }
}
