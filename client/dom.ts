/** Petits outils DOM : création d'éléments, fenêtres modales, sprites. */

type Enfant = Node | string | number | false | null | undefined;
type Attrs = Record<string, unknown>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...enfants: Enfant[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false || v === null) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else if (k === "class") el.className = String(v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  el.append(...enfants.filter((e) => e !== false && e !== null && e !== undefined).map((e) => (typeof e === "number" ? String(e) : (e as Node | string))));
  return el;
}

export const bouton = (texte: Enfant, onclick: (e: MouseEvent) => void, attrs: Attrs = {}) => h("button", { type: "button", onclick, ...attrs }, texte);

export type Fenetre = { el: HTMLDialogElement; corps: HTMLElement; fermer: () => void };

/**
 * Fenêtre modale native : focus piégé et fond inerte. `echap` est appelé par la touche Échap ;
 * sans lui, la touche ferme la fenêtre.
 */
export function fenetre(classe: string, titre: string, echap?: () => void, surFermeture?: () => void): Fenetre {
  const corps = h("div", { class: "corps" });
  const el = h("dialog", { class: classe, "aria-label": titre }, corps);
  let ferme = false;
  const fermer = () => {
    if (ferme) return;
    ferme = true;
    el.close();
    el.remove();
    surFermeture?.();
  };
  el.addEventListener("cancel", (e) => {
    e.preventDefault();
    (echap ?? fermer)();
  });
  // Chromium ferme de force après deux Échap : on rouvre pour ne pas perdre l'écran.
  el.addEventListener("close", () => {
    if (!ferme && el.isConnected) el.showModal();
  });
  document.body.append(el);
  el.showModal();
  return { el, corps, fermer };
}

/** Ferme tout : utilisé au retour à la connexion. */
export function fermerTout() {
  for (const d of document.querySelectorAll("dialog")) d.remove();
}

export const modaleOuverte = () => document.querySelector("dialog[open]") !== null;

/** Question à deux réponses, sans geste involontaire : le bouton prudent reçoit le focus. */
export function confirmer(titre: string, message: string, oui: string, non: string): Promise<boolean> {
  return new Promise((resoudre) => {
    const finir = (v: boolean) => {
      f.fermer();
      resoudre(v);
    };
    const f = fenetre("boite", titre, () => finir(false));
    const prudent = bouton(non, () => finir(false), { class: "principal" });
    f.corps.append(h("h2", {}, titre), h("p", {}, message), h("div", { class: "rangee" }, prudent, bouton(oui, () => finir(true))));
    prudent.focus();
  });
}

/** Une case d'une planche de sprites affichée en CSS. `echelle` est entière pour rester nette. */
export function sprite(url: string, largeur: number, hauteur: number, colonnes: number, lignes: number, echelle: number, classe = "") {
  const el = h("span", { class: `sprite ${classe}`, "aria-hidden": "true" });
  el.style.width = `${largeur * echelle}px`;
  el.style.height = `${hauteur * echelle}px`;
  el.style.backgroundImage = `url("${url}")`;
  el.style.backgroundSize = `${largeur * colonnes * echelle}px ${hauteur * lignes * echelle}px`;
  return el;
}

export function caseSprite(el: HTMLElement, colonne: number, ligne: number) {
  el.style.backgroundPosition = `-${colonne * parseFloat(el.style.width)}px -${ligne * parseFloat(el.style.height)}px`;
}

/** Certaines planches n'ont que deux lignes (marche), sans image de coup d'épée. */
export const lignesDe = (cle: string) => (cle === "Child" || cle === "OldWoman" ? 2 : 7);

/** Sprite d'un héros ou d'un personnage de 16 px (4 directions en colonnes). */
export function perso(cle: string, echelle = 3, colonne = 0) {
  const el = sprite(`/assets/heros/${cle}/SpriteSheet.png`, 16, 16, 4, lignesDe(cle), echelle);
  caseSprite(el, colonne, 0);
  return el;
}

export const animal = (cle: string, echelle = 3) => sprite(`/assets/animaux/${cle}/SpriteSheet.png`, 16, 16, 2, 1, echelle);

export const visage = (dossier: "heros" | "boss" | "animaux" | "monstres", cle: string) => h("img", { class: "visage", src: `/assets/${dossier}/${cle}/Faceset.png`, alt: "", width: 76, height: 76 });

export const reduit = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const attendre = (ms: number) => new Promise<void>((r) => setTimeout(r, reduit() ? Math.min(ms, 50) : ms));
