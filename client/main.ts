/** Point d'entrée du client : enchaîne les écrans. */
import type { Child, Session } from "../shared/contract";
import type { Outil } from "../shared/professeurs";
import { api, quandSessionPerdue } from "./api";
import { fermerTout, h } from "./dom";
import { ecranConnexion } from "./ecrans/connexion";
import { ecranEnfants } from "./ecrans/enfants";
import { ecranJeu, type Partie } from "./ecrans/jeu";
import { ecranParent } from "./ecrans/parent";
import { signaler } from "./epreuves/epreuve";
import { persister } from "./reseau";
import { brancherSons, musique } from "./son";
import "./styles/base.css";
import "./styles/ecrans.css";
import "./styles/monde.css";
import "./styles/epreuves.css";

const racine = document.getElementById("jeu")!;
let partie: Partie | undefined;
/** Numéro d'écran : une partie qui finit de charger après un changement d'écran est jetée. */
let ecran = 0;

function changer() {
  partie?.arreter();
  partie = undefined;
  return ++ecran;
}

function connexion(session?: Session, info?: string) {
  changer();
  musique("village");
  ecranConnexion(racine, session, accueil, info);
}

function accueil(s: Session) {
  if (!s.connecte) return connexion(s);
  changer();
  musique("village");
  ecranEnfants(racine, s, {
    jouer: (e) => void jouer(e),
    parent: () => {
      changer();
      ecranParent(racine, s, (nouvelle) => accueil(nouvelle));
    },
    sortir: () => void persister(api.deconnecter).then((x) => x && connexion(x)).catch(signaler),
  });
}

async function jouer(enfant: Child) {
  const moi = changer();
  const p = await ecranJeu(racine, enfant, () => void demarrer(), () => moi === ecran);
  if (moi !== ecran) return p?.arreter();
  partie = p;
}

async function demarrer() {
  changer();
  try {
    const s = await persister(api.session, "Impossible de joindre le jeu.");
    if (s) return accueil(s);
  } catch (e) {
    await signaler(e);
  }
  const b = h("button", { type: "button", class: "principal", onclick: () => void demarrer() }, "Réessayer");
  racine.replaceChildren(h("div", { class: "page accueil" }, h("p", { class: "carton" }, "Le jeu n'est pas joignable."), b));
}

quandSessionPerdue(() => {
  fermerTout();
  connexion(undefined, "Tu as été déconnecté. Reconnecte-toi.");
});

brancherSons();
void demarrer();

// Accès réservé aux tests, absent du paquet de production.
if (import.meta.env.MODE !== "production") {
  Object.assign(window, {
    __quete: {
      get pret() {
        return partie !== undefined && partie.scene.hposition.x > 0;
      },
      etat: () => partie?.etat(),
      position: () => partie?.scene.hposition,
      buissons: () => partie?.scene.buissonsRestants,
      /** Pose le héros juste sous un personnage, tourné vers lui ; `ecart` l'éloigne de quelques cases. */
      devant(pnj: string, ecart = 0) {
        const p = partie?.scene.carte.personnages.find((x) => x.pnj === pnj);
        if (p) partie!.scene.placer(p.x + Math.floor(p.w / 2), p.y + p.h + ecart, "haut");
      },
      aller(x: number, y: number) {
        partie?.scene.placer(x, y);
      },
      lieu: () => partie?.lieu(),
      /** Pose le héros juste devant la porte d'un professeur, tourné vers elle. */
      porte(domaine: string) {
        const m = partie?.scene.carte.maisons.find((x) => x.domaine === domaine);
        if (m) partie!.scene.placer(m.porte.x, m.porte.y + 1, "haut");
      },
      outils: (o: Outil[]) => partie?.scene.definirOutils(o),
    },
  });
} else if ("serviceWorker" in navigator) {
  addEventListener("load", () => void navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
