/** Coupure réseau : on garde la demande (et la réponse de l'enfant) et on propose de réessayer. */
import { ErreurReseau } from "./api";
import { bouton, fenetre, h } from "./dom";

function panne(message: string): Promise<boolean> {
  return new Promise((resoudre) => {
    const finir = (v: boolean) => {
      f.fermer();
      resoudre(v);
    };
    const f = fenetre("boite alerte", "Connexion coupée", () => finir(false));
    const reessayer = bouton("Réessayer", () => finir(true), { class: "principal" });
    f.corps.append(
      h("h2", {}, "Oups, la connexion est coupée"),
      h("p", { role: "alert" }, message),
      h("p", {}, "Rien n'est perdu. Vérifie le Wi-Fi, puis réessaie."),
      h("div", { class: "rangee" }, reessayer, bouton("Abandonner", () => finir(false))),
    );
    reessayer.focus();
  });
}

/** Relance `action` tant que l'enfant le demande. Rend `undefined` s'il abandonne. */
export async function persister<T>(action: () => Promise<T>, message = "Le jeu n'arrive pas à joindre le serveur."): Promise<T | undefined> {
  for (;;) {
    try {
      return await action();
    } catch (e) {
      if (!(e instanceof ErreurReseau)) throw e;
      if (!(await panne(message))) return undefined;
    }
  }
}
