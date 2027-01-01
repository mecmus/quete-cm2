/** Connexion et création de famille. Rien de ce qui est tapé ici n'est gardé sur l'appareil. */
import type { Session } from "../../shared/contract";
import { api, ErreurApi, SessionPerdue } from "../api";
import { bouton, h, perso } from "../dom";
import { persister } from "../reseau";
import { PROFESSEURS } from "../../shared/professeurs";

export function champ(libelle: string, attrs: Record<string, unknown>) {
  const input = h("input", { required: true, ...attrs });
  return { input, el: h("label", { class: "champ-libelle" }, h("span", {}, libelle), input) };
}

/** Formulaire dont l'erreur du serveur s'affiche sur place. */
export function formulaire(libelle: string, champs: { el: HTMLElement }[], envoyer: () => Promise<void>, ...extra: HTMLElement[]) {
  const erreur = h("p", { class: "erreur", role: "alert" });
  const ok = h("button", { type: "submit", class: "principal" }, libelle);
  const form = h("form", {}, ...champs.map((c) => c.el), ...extra, erreur, ok);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    erreur.textContent = "";
    ok.disabled = true;
    try {
      await persister(envoyer);
    } catch (err) {
      if (!(err instanceof SessionPerdue)) erreur.textContent = err instanceof ErreurApi ? err.message : "Quelque chose n'a pas marché.";
      if (!(err instanceof ErreurApi || err instanceof SessionPerdue)) console.error(err);
    } finally {
      ok.disabled = false;
    }
  });
  return form;
}

export function ecranConnexion(racine: HTMLElement, session: Session | undefined, suite: (s: Session) => void, info?: string) {
  const zone = h("div", { class: "carton" });
  const afficher = (creation: boolean) => {
    const login = champ("Identifiant de la famille", { name: "login", autocomplete: "username", autocapitalize: "off", maxlength: 32, ...(creation && { minlength: 3, pattern: "[\\p{L}\\p{N}._\\-]+", title: "Lettres, chiffres, point, tiret ou tiret bas, sans espace" }) });
    const mdp = champ(creation ? "Mot de passe (8 caractères au moins)" : "Mot de passe", { name: "password", type: "password", autocomplete: creation ? "new-password" : "current-password", minlength: creation ? 8 : undefined, maxlength: 200 });
    const code = champ("Code d'invitation", { name: "code", autocomplete: "off" });
    const pin = champ("Code parent (4 à 8 chiffres)", { name: "pin", type: "password", inputmode: "numeric", pattern: "[0-9]{4,8}", maxlength: 8, autocomplete: "off" });
    const form = formulaire(creation ? "Créer la famille" : "Entrer dans le jeu", creation ? [code, login, mdp, pin] : [login, mdp], async () => {
      const s = creation
        ? await api.creerFamille({ signupCode: code.input.value, login: login.input.value.trim(), password: mdp.input.value, pin: pin.input.value })
        : await api.connecter(login.input.value.trim(), mdp.input.value);
      form.reset();
      suite(s);
    });
    zone.replaceChildren(
      h("h2", {}, creation ? "Créer une famille" : "Se connecter"),
      info ? h("p", { class: "info", role: "status" }, info) : "",
      form,
      session?.creationOuverte === false && !creation ? "" : bouton(creation ? "J'ai déjà un compte" : "Créer une famille", () => afficher(!creation), { class: "lien" }),
    );
  };
  afficher(false);
  // Le titre sur une enseigne, et les huit professeurs qui attendent les nouveaux élèves.
  racine.replaceChildren(h("div", { class: "page accueil bienvenue" },
    h("header", { class: "enseigne" },
      h("h1", {}, "Les Gardiens du Savoir"),
      h("p", {}, "Explore le monde, aide ses habitants et deviens un Gardien !")),
    zone,
    h("div", { class: "parade", "aria-hidden": "true" }, perso("Boy", 4, 3), ...PROFESSEURS.map((p) => perso(p.sprite, 4)), perso("EggGirl", 4, 2))));
}
