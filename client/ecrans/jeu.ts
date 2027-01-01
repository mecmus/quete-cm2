/** L'écran de jeu : le monde Phaser, le bandeau des points et les fenêtres qu'on ouvre depuis le monde. */
import type { Child, GameState, Quest, QuestStatus, Zone } from "../../shared/contract";
import { PROFESSEURS, type Domaine, type Outil } from "../../shared/professeurs";
import { QUETES } from "../../shared/quetes";
import { api } from "../api";
import { bouton, h, modaleOuverte } from "../dom";
import { jouerEpreuve, signaler } from "../epreuves/epreuve";
import { creerEntrees } from "../monde/entrees";
import { SALLES } from "../monde/interieurs";
import { SECRETS } from "../monde/lieux";
import { miniCarte } from "../monde/reperes";
import { type Cible, lancerMonde, type Monde } from "../monde/scene";
import { persister } from "../reseau";
import { basculerMuet, estMuet, musique, son } from "../son";
import { ouvrirBoutique } from "./boutique";
import { coffreFerme, obstacle, parler } from "./dialogue";
import { ouvrirJournal, REGIONS } from "./journal";
import { parlerProfesseur } from "./professeur";

export type Partie = { scene: Monde; etat: () => GameState; lieu: () => Domaine | undefined; arreter(): void };
const CRISTAUX: Zone[] = ["foret", "montagne", "ruines", "port"];
const prof = (d: Domaine) => PROFESSEURS.find((p) => p.domaine === d)!;
/** Les outils ne sont pas encore au contrat : le serveur les ajoutera à l'état de la partie. */
type Apports = GameState & { outils?: Outil[]; domaines?: Domaine[] };
const outilsDe = (e: GameState) => (e as Apports).outils ?? [];
const domainesDe = (e: GameState) => (e as Apports).domaines;

export async function ecranJeu(racine: HTMLElement, enfant: Child, quitter: () => void, actuel: () => boolean): Promise<Partie | undefined> {
  racine.replaceChildren(h("p", { class: "chargement", role: "status" }, "Le monde se prépare…"));
  let etat: GameState;
  try {
    const e = await persister(() => api.etat(enfant.id), "Impossible de charger ta partie.");
    if (!e) return void quitter();
    etat = e;
  } catch (err) {
    await signaler(err);
    return void quitter();
  }
  // L'écran a changé pendant le chargement (session perdue) : on n'affiche rien.
  if (!actuel()) return;

  let suivie: string | undefined;
  let cible: Cible = null;
  let occupe = false;
  let salle: Domaine | undefined;
  const statutDe = (id: string): QuestStatus => etat.quetes.find((q) => q.id === id)?.statut ?? "verrouillee";

  const conteneur = h("div", { class: "toile" });
  const points = h("span", { class: "points-total" });
  const cristaux = h("span", { class: "cristaux", role: "img" });
  const son_ = bouton("", () => {
    basculerMuet();
    majSon();
  }, { class: "muet" });
  const majSon = () => {
    son_.textContent = estMuet() ? "🔇 Son coupé" : "🔊 Son";
    son_.setAttribute("aria-pressed", String(estMuet()));
  };
  majSon();
  const invite = h("p", { class: "invite", role: "status", hidden: true });
  const banniere = h("p", { class: "banniere", "aria-live": "polite" });
  const annoncer = (texte: string) => {
    banniere.textContent = texte;
    banniere.classList.remove("visible");
    void banniere.offsetWidth;
    banniere.classList.add("visible");
  };

  const entrees = creerEntrees(() => agir());
  // La toile doit être dans la page avant de démarrer Phaser, qui mesure sa taille.
  const monde = h("div", { class: "monde" }, conteneur);
  racine.replaceChildren(monde);

  function inviter(c: Cible) {
    cible = c;
    invite.hidden = !c;
    if (!c) return;
    const comment = matchMedia("(pointer: coarse)").matches ? "Touche « Agir »" : "Appuie sur Espace";
    const outil = c.type === "obstacle" && scene.possede(c.obstacle.outil);
    invite.textContent = c.type === "boutique" ? `${comment} pour entrer dans la boutique`
      : c.type === "maison" ? `Maison de ${prof(c.domaine).nom} · ${prof(c.domaine).titre}`
        : c.type === "prof" ? `${comment} pour parler à ${prof(c.domaine).nom}`
          : c.type === "pnj" ? `${comment} pour ${c.personnage.coffre ? "ouvrir le coffre" : `parler à ${c.personnage.nom}`}`
            : c.obstacle.id === "barque" ? `${comment} pour ${outil ? "prendre la barque" : "regarder la barque"}`
              : `${comment} pour ${outil ? "dégager le passage" : "regarder ce qui barre le passage"}`;
  }

  const { jeu, scene } = lancerMonde(conteneur, {
    entrees,
    skin: etat.enfant.skin,
    compagnon: etat.compagnon,
    position: etat.position,
    outils: outilsDe(etat),
    pret: () => actualiser(etat),
    proche: inviter,
    region(z) {
      annoncer(REGIONS[z]);
      if (!occupe) musique(z === "village" ? "village" : "aventure");
    },
    lieu(d) {
      salle = d;
      monde.classList.toggle("dedans", !!d);
      inviter(null);
      if (d) {
        annoncer(SALLES[d].nom);
        reperes.fleche.hidden = true;
      }
    },
    monstre(z) {
      if (occupe || modaleOuverte()) return;
      son("Hit");
      void epreuve(z);
    },
    image: (x, y, vue) => reperes.maj(x, y, vue),
  });
  const reperes = miniCarte(scene.carte, () => journal());

  function actualiser(nouveau: GameState) {
    etat = nouveau;
    points.textContent = `★ ${etat.points} points`;
    cristaux.replaceChildren(...CRISTAUX.map((z) => h("span", { class: `cristal ${z} ${etat.cristaux.includes(z) ? "" : "absent"}` })));
    cristaux.setAttribute("aria-label", `${etat.cristaux.length} cristaux sur 4`);
    scene.definirOutils(outilsDe(etat));
    scene.changerSkin(etat.enfant.skin);
    scene.changerCompagnon(etat.compagnon);
    // Un trésor derrière un obstacle n'est pas proposé tant qu'on n'a pas l'outil.
    const accessible = (id: string) => {
      const secret = SECRETS.find((s) => s.tresor === QUETES.find((q) => q.id === id)?.pnj);
      return !secret || scene.possede(secret.outil);
    };
    if (!suivie || statutDe(suivie) !== "disponible") suivie = QUETES.find((q) => statutDe(q.id) === "disponible" && accessible(q.id))?.id;
    viser();
  }

  function viser() {
    for (const p of scene.carte.personnages) {
      const statuts = p.quetes.map(statutDe);
      const statut = !statuts.length ? undefined : statuts.includes("disponible") ? "disponible" : statuts.includes("verrouillee") ? "verrouillee" : "reussie";
      scene.marquer(p.pnj, statut, suivie !== undefined && p.quetes.includes(suivie));
    }
    const p = scene.carte.personnages.find((x) => suivie && x.quetes.includes(suivie));
    reperes.viser(p && { x: p.x + p.w / 2, y: p.y + p.h / 2, nom: p.nom });
  }

  const journal = () => {
    if (modaleOuverte()) return;
    ouvrirJournal(etat, suivie, (id) => {
      suivie = id;
      viser();
    });
  };
  const boutique = () => {
    if (!modaleOuverte()) ouvrirBoutique(etat, actualiser);
  };

  async function epreuve(zone: Zone, quete?: Quest) {
    occupe = true;
    entrees.vider();
    invite.classList.add("cache");
    jeu.scene.pause("monde");
    const reussies = () => etat.quetes.filter((q) => q.statut === "reussie").length;
    const avant = { points: etat.points, reussies: reussies() };
    await jouerEpreuve({ enfantId: enfant.id, skin: etat.enfant.skin, zone, quete, surEtat: actualiser });
    occupe = false;
    invite.classList.remove("cache");
    entrees.vider();
    if (vivant) {
      jeu.scene.resume("monde");
      if (etat.points > avant.points || reussies() > avant.reussies) scene.celebrer();
      musique(zone === "village" ? "village" : "aventure");
    }
  }

  function agir() {
    if (modaleOuverte() || occupe) return;
    if (salle) {
      if (cible?.type !== "prof") return;
      entrees.vider();
      return parlerProfesseur(cible.domaine);
    }
    if (cible?.type === "boutique") return boutique();
    if (cible?.type === "obstacle") {
      const { id, outil } = cible.obstacle;
      entrees.vider();
      if (!scene.possede(outil)) {
        const p = PROFESSEURS.find((x) => x.outil === outil)!;
        return obstacle(id, outil, p, domainesDe(etat)?.includes(p.domaine) === false);
      }
      return id === "barque" ? scene.traverser() : scene.ouvrir(cible.obstacle);
    }
    if (cible?.type !== "pnj") return scene.frapper();
    const quetes = cible.personnage.quetes.map((id) => QUETES.find((q) => q.id === id)!);
    const q = quetes.find((x) => statutDe(x.id) === "disponible") ?? quetes[0];
    entrees.vider();
    if (!q) return coffreFerme();
    parler(q, statutDe(q.id), new Set(etat.quetes.filter((x) => x.statut === "reussie").map((x) => x.id)), () => void epreuve(q.zone, q));
  }

  let sauvee = "";
  const sauver = () => {
    const p = scene.hposition;
    if (!p.x || `${p.x},${p.y}` === sauvee) return;
    sauvee = `${p.x},${p.y}`;
    // Sans importance si cela échoue : la prochaine sauvegarde corrigera.
    void api.position(enfant.id, p).catch(() => (sauvee = ""));
  };
  const minuterie = setInterval(sauver, 8000);
  addEventListener("pagehide", sauver);

  let vivant = true;
  const hud = h("header", { class: "hud" },
    h("div", { class: "infos" }, h("strong", { class: "pseudo" }, enfant.pseudo), points, cristaux),
    h("nav", { "aria-label": "Menu du jeu" },
      bouton("Quêtes", journal, { class: "ouvrir-journal" }),
      bouton("Boutique", boutique, { class: "ouvrir-boutique" }),
      son_,
      bouton("Sortir", () => {
        sauver();
        quitter();
      }, { class: "sortir" })));
  monde.append(hud, banniere, reperes.el, reperes.fleche, invite, entrees.commandes);
  // Un clic ne garde pas le focus : ensuite, Espace agit sur le héros et non sur le bouton.
  for (const zone of [hud, reperes.el, entrees.commandes]) zone.addEventListener("mousedown", (e) => e.preventDefault());

  return {
    scene,
    etat: () => etat,
    lieu: () => salle,
    arreter() {
      vivant = false;
      clearInterval(minuterie);
      removeEventListener("pagehide", sauver);
      entrees.detacher();
      jeu.destroy(true);
    },
  };
}
