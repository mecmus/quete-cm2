/** Espace parent, derrière le code PIN. */
import { ARTICLES, TENUES_DE_DEPART } from "../../shared/boutique";
import type { Domaine, ParentOverview, Session } from "../../shared/contract";
import { api, ErreurApi } from "../api";
import { bouton, confirmer, h, perso } from "../dom";
import { signaler } from "../epreuves/epreuve";
import { persister } from "../reseau";
import { STATUTS } from "./boutique";
import { champ, formulaire } from "./connexion";
import { imageBadge } from "./icones";
import { MATIERES, prof } from "./logique";
import { programme } from "./programme";

/** Tenues proposées à la création d'un joueur : celles que le serveur accepte, avec leur nom. */
const TENUES = ARTICLES.filter((a) => a.type === "skin" && TENUES_DE_DEPART.includes(a.sprite!));

const page = (racine: HTMLElement, ...contenu: (Node | string)[]) => racine.replaceChildren(h("div", { class: "page parent" }, ...contenu));

export function ecranParent(racine: HTMLElement, s: Session, retour: (s: Session) => void) {
  let session = s;

  function codePin(info?: string) {
    const pin = champ("Code parent", { name: "pin", type: "password", inputmode: "numeric", pattern: "[0-9]{4,8}", maxlength: 8, autocomplete: "off" });
    const form = formulaire("Ouvrir l'espace parent", [pin], async () => {
      session = await api.ouvrirParent(pin.input.value);
      form.reset();
      await charger();
    });
    page(racine, h("div", { class: "carton" }, h("h1", {}, "Espace parent"), info ? h("p", { class: "info" }, info) : "", form, bouton("Retour", () => retour(session), { class: "lien" })));
    pin.input.focus();
  }

  /** Lance une action de parent ; si les 10 minutes sont passées, on redemande le code. */
  async function faire<T>(action: () => Promise<T>, suite: (v: T) => unknown) {
    try {
      const v = await persister(action);
      if (v !== undefined) await suite(v);
    } catch (e) {
      if (e instanceof ErreurApi && (e.statut === 403 || e.statut === 401)) codePin("Le mode parent s'est refermé. Entrez à nouveau le code.");
      else await signaler(e);
    }
  }
  const charger = () => faire(api.parent, dessiner);
  const apresSession = async (nouvelle: Session) => {
    session = nouvelle;
    await charger();
  };

  const regler = (id: string) => async (domaines: Domaine[]) => {
    let accepte = false;
    await faire(() => api.reglerDomaines(id, domaines), () => (accepte = true));
    return accepte;
  };

  function ajoutEnfant() {
    const pseudo = champ("Pseudo (pas le vrai nom)", { name: "pseudo", maxlength: 20, pattern: ".*\\S.*", autocomplete: "off" });
    const tenues = h("fieldset", { class: "tenues" }, h("legend", {}, "Tenue"), ...TENUES.map(({ sprite, nom }, i) =>
      h("label", {}, h("input", { type: "radio", name: "skin", value: sprite, checked: i === 0 }), perso(sprite!, 3), h("span", {}, nom))));
    const form = formulaire("Ajouter ce joueur", [pseudo], async () => {
      const skin = tenues.querySelector<HTMLInputElement>("input:checked")!.value;
      await faire(() => api.ajouterEnfant(pseudo.input.value.trim(), skin), apresSession);
    }, tenues);
    return form;
  }

  function dessiner(o: ParentOverview) {
    const attente = o.bons.filter((b) => b.statut === "en_attente");
    const decides = o.bons.filter((b) => b.statut !== "en_attente").slice(-6).reverse();
    const decider = (id: string, d: "valide" | "refuse") => faire(() => api.decider(id, d), dessiner);

    const limite = champ("Temps d'écran maximum par semaine (minutes)", { type: "number", min: 0, max: 1200, step: 15, value: o.limiteEcranMinutes });
    const nom = champ("Nom de la récompense", { maxlength: 60, pattern: ".*\\S.*" });
    const prix = champ("Prix en points", { type: "number", min: 1, max: 100000, step: 1 });

    page(racine,
      h("header", { class: "tete" }, h("h1", {}, "Espace parent"), bouton("Fermer l'espace parent", () => void faire(api.fermerParent, retour), { class: "principal" })),
      h("section", { class: "carton bons" }, h("h2", {}, "Bons à valider"),
        attente.length ? h("ul", {}, ...attente.map((b) => h("li", { "data-id": b.id },
          h("span", {}, h("strong", {}, b.pseudo), ` : ${b.nom} (${b.prix} points)`),
          h("span", { class: "rangee" },
            bouton("Valider", () => void decider(b.id, "valide"), { class: "principal valider-bon" }),
            bouton("Refuser", async () => {
              if (await confirmer("Refuser ce bon ?", `Les ${b.prix} points seront rendus à ${b.pseudo}.`, "Refuser le bon", "Annuler")) await decider(b.id, "refuse");
            })))))
          : h("p", {}, "Aucun bon en attente."),
        decides.length ? h("details", {}, h("summary", {}, "Derniers bons décidés"), h("ul", {}, ...decides.map((b) => h("li", {}, h("span", {}, `${b.pseudo} : ${b.nom}`), h("span", {}, STATUTS[b.statut]))))) : ""),

      h("section", { class: "carton" }, h("h2", {}, "Joueurs et progrès"),
        ...o.enfants.map((x) => h("article", { class: "progres" },
          h("h3", {}, x.enfant.pseudo),
          h("p", {}, `${x.points} points disponibles, ${x.pointsCumules} gagnés en tout. Écran cette semaine : ${x.minutesCetteSemaine} min.`),
          h("h4", {}, "Badges"),
          x.badges.length ? h("ul", { class: "badges-suivi" }, ...x.badges.map((d) => h("li", {}, imageBadge(d), h("span", {}, prof(d).titre))))
            : h("p", {}, "Pas encore de badge."),
          programme(x, regler(x.enfant.id)),
          x.matieres.some((m) => m.reponses)
            ? h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "Matière"), h("th", {}, "Réponses justes"), h("th", {}, "Réussite"))),
              h("tbody", {}, ...x.matieres.filter((m) => m.reponses).map((m) => h("tr", {}, h("td", {}, MATIERES[m.matiere]), h("td", {}, `${m.justes} sur ${m.reponses}`), h("td", {}, `${Math.round((100 * m.justes) / m.reponses)} %`)))))
            : h("p", {}, "Pas encore de réponses."),
          x.notionsARevoir.length ? h("div", {}, h("h4", {}, "Notions à revoir"), h("ul", {}, ...x.notionsARevoir.map((n) => h("li", {}, `${n.titre} (${n.erreurs} erreur${n.erreurs > 1 ? "s" : ""})`)))) : "",
          bouton(`Supprimer ${x.enfant.pseudo}`, async () => {
            if (await confirmer("Supprimer ce joueur ?", `Toute la progression de ${x.enfant.pseudo} sera effacée pour toujours.`, "Supprimer", "Annuler"))
              await faire(() => api.supprimerEnfant(x.enfant.id), apresSession);
          }, { class: "danger" }))),
        h("h3", {}, "Ajouter un joueur"), ajoutEnfant()),

      h("section", { class: "carton" }, h("h2", {}, "Temps d'écran"),
        formulaire("Enregistrer la limite", [limite], () => faire(() => api.reglerLimite(Number(limite.input.value)), dessiner))),

      h("section", { class: "carton" }, h("h2", {}, "Récompenses maison"),
        o.recompenses.length ? h("ul", {}, ...o.recompenses.map((r) => h("li", {}, h("span", {}, `${r.nom} : ${r.prix} points`), bouton("Retirer", () => void faire(() => api.retirerRecompense(r.id), dessiner)))))
          : h("p", {}, "Aucune récompense créée."),
        formulaire("Ajouter la récompense", [nom, prix], () => faire(() => api.ajouterRecompense(nom.input.value.trim(), Number(prix.input.value)), dessiner))),
    );
  }

  if ((s.parentJusqua ?? 0) > Date.now()) void charger();
  else codePin();
}
