/** L'écran de jeu : le monde Phaser, le bandeau des points et les fenêtres qu'on ouvre depuis le monde. */
import type { Child, Difficulte, Domaine, GameState, Quest, QuestStatus, Zone } from "../../shared/contract";
import { QUETES } from "../../shared/quetes";
import { api } from "../api";
import { h, modaleOuverte } from "../dom";
import { type Demande, jouerEpreuve, signaler } from "../epreuves/epreuve";
import { creerEntrees } from "../monde/entrees";
import { SALLES } from "../monde/interieurs";
import { miniCarte } from "../monde/reperes";
import { type Cible, lancerMonde, type Monde } from "../monde/scene";
import { persister } from "../reseau";
import { musique, son } from "../son";
import { ouvrirBadges } from "./badges";
import { ouvrirBoutique } from "./boutique";
import { obstacle, parler } from "./dialogue";
import { bandeau, texteInvite } from "./hud";
import { ouvrirJournal, REGIONS } from "./journal";
import { prof, profDeLOutil, statutPersonnage } from "./logique";
import { type Chez, parlerProfesseur, voirLecon } from "./professeur";

export type Partie = { scene: Monde; etat: () => GameState; lieu: () => Domaine | undefined; arreter(): void };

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
  const invite = h("p", { class: "invite", role: "status", hidden: true });
  const banniere = h("p", { class: "banniere", "aria-live": "polite" });
  /** Le bas du bandeau : le nom d'un lieu s'affiche juste dessous, et les salles commencent après lui. */
  const marge = () => Math.ceil(hud.el.getBoundingClientRect().bottom);
  const annoncer = (texte: string) => {
    banniere.style.top = `${marge() + 6}px`;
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
    invite.textContent = texteInvite(c, c.type === "obstacle" && scene.possede(c.obstacle.outil));
  }

  const { jeu, scene } = lancerMonde(conteneur, {
    entrees,
    skin: etat.enfant.skin,
    compagnon: etat.compagnon,
    position: etat.position,
    outils: etat.outils,
    marge,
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
    hud.maj(etat);
    scene.definirOutils(etat.outils);
    scene.changerSkin(etat.enfant.skin);
    scene.changerCompagnon(etat.compagnon);
    if (!suivie || statutDe(suivie) !== "disponible") suivie = QUETES.find((q) => statutDe(q.id) === "disponible")?.id;
    viser();
  }

  function viser() {
    for (const p of scene.carte.personnages) {
      const statut = statutPersonnage(p.quetes.map(statutDe));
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
  const badges = () => {
    if (!modaleOuverte()) ouvrirBadges(etat);
  };
  const boutique = () => {
    if (!modaleOuverte()) ouvrirBoutique(etat, actualiser);
  };

  async function epreuve(zone: Zone, demande: Pick<Demande, "quete" | "niveau" | "examen" | "avaitLeBadge" | "surLecon"> = {}) {
    occupe = true;
    entrees.vider();
    invite.classList.add("cache");
    // Dans une maison, le monde dort déjà : c'est la salle qu'on met en pause.
    const scenePausee = salle ? "piece" : "monde";
    jeu.scene.pause(scenePausee);
    const reussies = () => etat.quetes.filter((q) => q.statut === "reussie").length + etat.badges.length;
    const avant = { points: etat.points, reussies: reussies() };
    await jouerEpreuve({ ...demande, enfantId: enfant.id, skin: etat.enfant.skin, zone, surEtat: actualiser });
    occupe = false;
    invite.classList.remove("cache");
    entrees.vider();
    if (vivant) {
      jeu.scene.resume(scenePausee);
      if (scenePausee === "monde" && (etat.points > avant.points || reussies() > avant.reussies)) scene.celebrer();
      musique(zone === "village" ? "village" : "aventure");
    }
  }

  const chez: Chez = {
    enfantId: enfant.id,
    etat: () => etat,
    examen: (d) => void epreuve(prof(d).zone, { examen: d, avaitLeBadge: etat.badges.includes(d), surLecon: (x) => voirLecon(x, chez) }),
  };
  const quete = (q: Quest) => (niveau: Difficulte) => void epreuve(q.zone, { quete: q, niveau });

  function agir() {
    if (modaleOuverte() || occupe) return;
    if (salle) {
      if (cible?.type !== "prof") return;
      entrees.vider();
      return parlerProfesseur(cible.domaine, chez);
    }
    if (cible?.type === "boutique") return boutique();
    if (cible?.type === "obstacle") {
      const { id, outil } = cible.obstacle;
      entrees.vider();
      if (!scene.possede(outil)) return obstacle(id, outil, !etat.domaines.includes(profDeLOutil(outil).domaine));
      return id === "barque" ? scene.traverser() : scene.ouvrir(cible.obstacle);
    }
    if (cible?.type !== "pnj") return scene.frapper();
    const quetes = cible.personnage.quetes.map((id) => QUETES.find((q) => q.id === id)!);
    const q = quetes.find((x) => statutDe(x.id) === "disponible") ?? quetes.find((x) => statutDe(x.id) === "reussie") ?? quetes[0];
    entrees.vider();
    if (q) parler(q, etat, quete(q));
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
  const hud = bandeau(enfant.pseudo, {
    journal,
    badges,
    boutique,
    sortir() {
      sauver();
      quitter();
    },
  });
  monde.append(hud.el, banniere, reperes.el, reperes.fleche, invite, entrees.commandes);
  // Un clic ne garde pas le focus : ensuite, Espace agit sur le héros et non sur le bouton.
  for (const zone of [hud.el, reperes.el, entrees.commandes]) zone.addEventListener("mousedown", (e) => e.preventDefault());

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
