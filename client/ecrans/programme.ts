/** « Matières à travailler » : le programme d'un enfant, réglé par un parent. */
import type { Domaine, Matiere, ParentOverview } from "../../shared/contract";
import { bouton, h } from "../dom";
import { basculerMatiere, cocheMatiere, domainesDe, MATIERES, prof } from "./logique";

type Enfant = ParentOverview["enfants"][number];

/** `enregistrer` rend vrai si le serveur a accepté le réglage. */
export function programme(x: Enfant, enregistrer: (domaines: Domaine[]) => Promise<boolean>): HTMLElement {
  let actifs = x.domaines;
  let enregistre = actifs.join();
  const message = h("p", { class: "message-programme", role: "status" });
  const cases = new Map<Domaine, HTMLInputElement>();
  const matieres = new Map<Matiere, HTMLInputElement>();

  const dire = (texte: string, classe = "") => {
    message.textContent = texte;
    message.className = `message-programme ${classe}`;
  };
  const rafraichir = () => {
    for (const [d, c] of cases) c.checked = actifs.includes(d);
    for (const [m, c] of matieres) {
      const coche = cocheMatiere(m, actifs);
      c.checked = coche === "tout";
      c.indeterminate = coche === "partie";
    }
  };
  const changer = (nouveaux: Domaine[]) => {
    actifs = nouveaux;
    rafraichir();
    if (!actifs.length) dire("Gardez au moins un domaine.", "erreur");
    else dire(actifs.join() === enregistre ? "" : "Modifications à enregistrer.");
  };

  const coche = (libelle: string, onchange: (v: boolean) => void, attrs: Record<string, unknown>) => {
    const input = h("input", { type: "checkbox", ...attrs });
    input.addEventListener("change", () => onchange(input.checked));
    return { input, el: h("label", {}, input, h("span", {}, libelle)) };
  };

  const groupes = (Object.keys(MATIERES) as Matiere[]).map((m) => {
    const globale = coche(MATIERES[m], (v) => changer(basculerMatiere(m, v, actifs)), { "data-matiere": m });
    matieres.set(m, globale.input);
    const details = domainesDe(m).map((d) => {
      const c = coche(prof(d).titre, (v) => changer(v ? [...actifs, d] : actifs.filter((a) => a !== d)), { "data-domaine": d });
      cases.set(d, c.input);
      return c.el;
    });
    // Une matière d'un seul domaine : la case globale suffit.
    return h("div", { class: "matiere" }, globale.el, details.length > 1 ? h("div", { class: "domaines" }, ...details) : "");
  });
  rafraichir();

  const valider = bouton("Enregistrer le programme", async () => {
    if (!actifs.length) return dire("Gardez au moins un domaine.", "erreur");
    valider.disabled = true;
    const demande = [...actifs];
    if (await enregistrer(demande)) {
      enregistre = actifs.join();
      dire(`✓ Programme de ${x.enfant.pseudo} enregistré.`, "ok");
    }
    valider.disabled = false;
  }, { class: "principal enregistrer-programme" });

  return h("fieldset", { class: "programme" },
    h("legend", {}, "Matières à travailler"),
    h("p", { class: "effet" }, "Rien n'est effacé. Les quêtes et les gardiens s'adaptent aux matières cochées. Les zones secrètes dépendent des badges : un domaine décoché ne permet plus de gagner le sien."),
    h("div", { class: "matieres" }, ...groupes),
    valider, message);
}
