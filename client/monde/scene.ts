/** La scène du monde : le héros, son compagnon, les personnages, les portes, les obstacles et les monstres. */
import Phaser from "phaser";
import type { Position, QuestStatus, Zone } from "../../shared/contract";
import type { Domaine, Outil } from "../../shared/professeurs";
import { reduit } from "../dom";
import { son } from "../son";
import { casesFermees, positionSure, surCase } from "./acces";
import { Ambiance } from "./ambiance";
import { BOSS } from "./boss";
import { type Carte, construireCarte, H, idx, L, type Personnage, TUILE, zoneDe } from "./carte";
import { chargerAnimal, chargerHeros, chargerMonde } from "./chargement";
import { COLONNE, type Direction, VECTEUR, zoomEntier } from "./deplacement";
import { coupDArme, creerAnimations, eclats, fleche, victoire } from "./effets";
import type { Entrees } from "./entrees";
import { Errants } from "./errants";
import { peindreSol } from "./fond";
import { Heros, VITESSE } from "./heros";
import { type Obstacle, QUAIS } from "./lieux";
import { creerTexturesMarques } from "./marques";
import { dessinerObstacle } from "./obstacles";
import { Piece } from "./piece";
import { coffreDe, imageModele, poserDecor } from "./rendu";

export type Cible =
  | { type: "pnj"; personnage: Personnage }
  | { type: "boutique" }
  | { type: "obstacle"; obstacle: Obstacle }
  | { type: "maison"; domaine: Domaine }
  | { type: "prof"; domaine: Domaine }
  | null;
export const cleCible = (c: Cible) => (!c ? "" : c.type === "pnj" ? c.personnage.pnj : c.type === "obstacle" ? c.obstacle.id : c.type === "boutique" ? c.type : `${c.type}-${c.domaine}`);

export type Liens = {
  entrees: Entrees;
  skin: string;
  compagnon?: string;
  position?: Position;
  outils?: Outil[];
  pret(): void;
  proche(c: Cible): void;
  region(z: Zone): void;
  monstre(z: Zone): void;
  /** Le héros entre dans une maison, ou en sort. */
  lieu(domaine?: Domaine): void;
  /** Appelé à chaque image, pour la mini-carte et la flèche. */
  image(x: number, y: number, ecran: { x: number; y: number; zoom: number; largeur: number; hauteur: number }): void;
};

const ARMES: Record<string, string> = { hache: "AxeTool", pioche: "Pickaxe", marteau: "Hammer" };

export class Monde extends Phaser.Scene {
  readonly carte: Carte = construireCarte();
  private hero!: Heros;
  private ami?: Phaser.GameObjects.Sprite;
  private skin: string;
  private compagnon?: string;
  private errants!: Errants;
  private ambiance!: Ambiance;
  private decor: Phaser.GameObjects.Image[] = [];
  private marques = new Map<string, Phaser.GameObjects.Image>();
  private coffres = new Map<string, Phaser.GameObjects.Sprite>();
  private buissons = new Map<number, Phaser.GameObjects.Image>();
  private obstacles = new Map<Obstacle, Phaser.GameObjects.Image>();
  private fermees = new Set<number>();
  private outils = new Set<Outil>();
  private trace: { x: number; y: number }[] = [];
  private trie = 0;
  private zone?: Zone;
  private cible: Cible = null;
  private pretes = false;
  private passe = false;
  private statuts = new Map<string, { statut?: QuestStatus; suivie: boolean }>();

  constructor(readonly liens: Liens) {
    super("monde");
    this.skin = liens.skin;
    this.outils = new Set(liens.outils);
  }

  preload() {
    chargerMonde(this, this.carte);
    chargerHeros(this, this.liens.skin);
    if (this.liens.compagnon) chargerAnimal(this, this.liens.compagnon);
  }

  create() {
    this.textures.addCanvas("sol", peindreSol(this.textures, this.carte));
    this.add.image(0, 0, "sol").setOrigin(0).setDepth(-10);
    creerAnimations(this);
    this.decor = poserDecor(this, this.carte);
    for (const b of this.carte.buissons) this.buissons.set(idx(b.x, b.y), imageModele(this, (["buisson", "buissonFeuillu", "buissonTouffu"] as const)[(b.x * 7 + b.y) % 3], b.x, b.y));
    this.poserObstacles();
    creerTexturesMarques(this);
    for (const p of this.carte.personnages) this.creerPersonnage(p);
    this.errants = new Errants(this, this.carte);
    this.ambiance = new Ambiance(this);

    const depart = positionSure(this.carte, this.liens.position, [...this.outils]);
    this.hero = new Heros(this, depart.x, depart.y, this.liens.skin);
    this.changerCompagnon(this.liens.compagnon);
    this.scene.add("piece", Piece);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, L * TUILE, H * TUILE);
    cam.startFollow(this.hero.sprite, true);
    cam.roundPixels = true;
    this.cadrer();
    this.scale.on("resize", () => this.cadrer());
    this.events.on("wake", () => {
      this.passe = false;
      this.cible = null;
      this.cadrer();
      if (!reduit()) cam.fadeIn(220);
      this.liens.lieu(undefined);
      this.liens.proche(null);
    });
    this.pretes = true;
    for (const [pnj, m] of this.statuts) this.appliquerMarque(pnj, m.statut, m.suivie);
    this.liens.pret();
  }

  private cadrer() {
    this.cameras.main.setZoom(zoomEntier(this.scale.width, this.scale.height));
    this.trie = 0;
  }

  private poserObstacles() {
    for (const o of this.carte.obstacles) this.obstacles.set(o, dessinerObstacle(this, o));
    this.fermees = casesFermees(this.carte, () => false);
  }

  private creerPersonnage(p: Personnage) {
    const x = (p.x + p.w / 2) * TUILE, pieds = (p.y + p.h) * TUILE;
    let haut = pieds - TUILE;
    if (p.coffre) this.coffres.set(p.pnj, coffreDe(this, p.pnj));
    else if (p.boss) {
      const [, hauteur, n] = BOSS[p.pnj];
      this.add.image(x, pieds - 1, "ombre").setScale(3.5, 1.8).setDepth(pieds - 10);
      const s = this.add.sprite(x, pieds + 4, p.pnj, 0).setOrigin(0.5, 1).setDepth(pieds - 8);
      this.anims.create({ key: p.pnj, frames: this.anims.generateFrameNumbers(p.pnj, { start: 0, end: n - 1 }), frameRate: 6, repeat: -1 });
      if (!reduit()) s.play(p.pnj);
      haut = pieds - Math.min(hauteur, 56) + 4;
    } else {
      this.add.image(x, pieds - 1, "ombre").setDepth(pieds - 10);
      this.add.sprite(x, pieds - 8, `h-${p.pnj}`, 0).setDepth(pieds - 8);
    }
    const marque = this.add.image(x, haut - 9, "marque-disponible").setDepth(100000).setVisible(false);
    this.marques.set(p.pnj, marque);
    if (!reduit()) this.tweens.add({ targets: marque, y: marque.y - 3, duration: 600, yoyo: true, repeat: -1 });
  }

  private bloque = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= L || y >= H) return true;
    const i = idx(x, y);
    return this.carte.murs[i] === 1 || this.buissons.has(i) || this.fermees.has(i);
  };

  /** Les outils gagnés auprès des professeurs. */
  definirOutils(outils: Outil[]) {
    this.outils = new Set(outils);
  }
  possede(o: Outil) {
    return this.outils.has(o);
  }

  get tenue() {
    return this.hero.skin;
  }

  changerSkin(skin: string) {
    this.skin = skin;
    const poser = () => {
      // Une tenue chargée en retard ne remplace pas celle choisie depuis.
      if (this.skin !== skin) return;
      this.hero.skin = skin;
      this.hero.sprite.setTexture(`h-${skin}`, COLONNE[this.hero.direction]);
    };
    if (this.textures.exists(`h-${skin}`)) return poser();
    this.load.once(`filecomplete-spritesheet-h-${skin}`, poser);
    chargerHeros(this, skin);
    this.load.start();
  }

  changerCompagnon(cle?: string) {
    if (cle === this.compagnon && this.ami) return;
    this.compagnon = cle;
    this.ami?.destroy();
    this.ami = undefined;
    if (!cle) return;
    const creer = () => {
      if (this.compagnon !== cle) return;
      this.ami?.destroy();
      const anim = `a-${cle}`;
      if (!this.anims.exists(anim)) this.anims.create({ key: anim, frames: this.anims.generateFrameNumbers(anim, {}), frameRate: 4, repeat: -1 });
      this.ami = this.add.sprite(this.hero.x, this.hero.y + 12, anim).play(anim);
    };
    if (this.textures.exists(`a-${cle}`)) return creer();
    this.load.once(`filecomplete-spritesheet-a-${cle}`, creer);
    chargerAnimal(this, cle);
    this.load.start();
  }

  /** Sans statut (coffre vide) : aucune marque. */
  marquer(pnj: string, statut: QuestStatus | undefined, suivie: boolean) {
    this.statuts.set(pnj, { statut, suivie });
    if (this.pretes) this.appliquerMarque(pnj, statut, suivie);
  }
  private appliquerMarque(pnj: string, statut: QuestStatus | undefined, suivie: boolean) {
    this.marques.get(pnj)?.setTexture(suivie ? "marque-suivie" : `marque-${statut ?? "disponible"}`).setVisible(!!statut);
    this.coffres.get(pnj)?.setFrame(statut === "reussie" ? 1 : 0);
  }

  celebrer() {
    victoire(this, this.hero.x, this.hero.y);
  }

  /** Action du héros quand personne n'est à portée : une flèche si un monstre est en ligne, sinon un coup d'épée. */
  frapper() {
    if (this.hero.coup > 0) return;
    this.hero.coup = 220;
    son("Sword");
    const { x, y, direction } = this.hero;
    const [vx, vy] = VECTEUR[direction];
    /** Distances devant et de côté. */
    const repere = (px: number, py: number) => [(px - x) * vx + (py - y) * vy, Math.abs((px - x) * vy - (py - y) * vx)];
    const grande = this.outils.has("epee");
    coupDArme(this, x, y, direction, grande ? "BigSword" : "epee");
    const chasse = grande && this.errants.chasser((px, py) => { const [d, c] = repere(px, py); return d > -6 && d < 30 && c < 18; });
    if (chasse) eclats(this, chasse.x, chasse.y, 0xdfe8ff);
    else if (this.outils.has("arc")) {
      const loin = this.errants.chasser((px, py) => { const [d, c] = repere(px, py); return d > 0 && d < 112 && c < 12; });
      if (loin) {
        fleche(this, x, y, loin);
        eclats(this, loin.x, loin.y, 0xdfe8ff);
      }
    }
    // L'épée touche la case devant et ses deux voisines de côté.
    for (const lateral of [-8, 0, 8]) {
      const i = Math.floor((x + vx * 14 + vy * lateral) / TUILE), j = Math.floor((y + 3 + vy * 14 + vx * lateral) / TUILE);
      const b = this.buissons.get(idx(i, j));
      if (!b) continue;
      this.buissons.delete(idx(i, j));
      eclats(this, i * TUILE + 8, j * TUILE + 8, 0x4f8a2e, 6);
      b.destroy();
    }
  }

  /** Fend, brise ou abat l'obstacle avec le bon outil. */
  ouvrir(o: Obstacle) {
    const image = this.obstacles.get(o);
    if (!image || !this.outils.has(o.outil)) return;
    this.obstacles.delete(o);
    this.fermees = casesFermees(this.carte, (x) => !this.obstacles.has(x));
    son("Secret1");
    coupDArme(this, this.hero.x, this.hero.y, this.hero.direction, ARMES[o.outil]);
    eclats(this, (o.x + o.w / 2) * TUILE, (o.y + o.h / 2) * TUILE, o.id === "tronc" ? 0x8a5a34 : 0xb9b6c3, 14);
    if (reduit()) image.destroy();
    else this.tweens.add({ targets: image, alpha: 0, y: image.y + 6, duration: 400, onComplete: () => image.destroy() });
    this.cible = null;
    this.liens.proche(null);
  }

  /** La barque fait la navette entre le port et l'île. */
  traverser() {
    const [a, b] = QUAIS;
    const vers = this.hero.x < (a.x + b.x) * 8 ? b : a;
    son("Jump");
    this.fondu(() => {
      this.placer(vers.x, vers.y, vers === b ? "droite" : "gauche");
      if (!reduit()) this.cameras.main.fadeIn(220);
      this.passe = false;
    });
  }

  private fondu(ensuite: () => void) {
    this.passe = true;
    if (reduit()) return ensuite();
    this.cameras.main.fadeOut(200);
    this.cameras.main.once("camerafadeoutcomplete", ensuite);
  }

  private entrer(domaine: Domaine, porte: { x: number; y: number }) {
    son("Accept");
    this.fondu(() => {
      // Dehors, le héros attend devant la porte : la position enregistrée reste valide.
      this.placer(porte.x, porte.y + 1, "bas");
      this.liens.lieu(domaine);
      this.scene.launch("piece", { domaine, monde: this, skin: this.skin });
      this.scene.sleep();
    });
  }

  /** En sortant d'une salle : de nouveau dehors, devant la porte. */
  sortir() {
    son("Accept");
    this.scene.stop("piece");
    this.scene.wake();
  }

  get hposition(): Position {
    return { x: Math.round(this.hero?.x ?? 0), y: Math.round(this.hero?.y ?? 0) };
  }
  get buissonsRestants() {
    return this.buissons.size;
  }

  /** Pose le héros sur une case (accès de test et retour d'épreuve). */
  placer(cx: number, cy: number, direction: Direction = "bas") {
    const { x, y } = surCase(cx, cy);
    this.hero.placer(x, y, direction);
    this.trace = [];
    this.ami?.setPosition(x, y + (direction === "haut" ? 14 : -10));
    this.errants.treve(2000);
    this.trie = 0;
  }

  update(temps: number, delta: number) {
    const dt = Math.min(delta, 50);
    const v = this.passe ? ([0, 0] as [number, number]) : this.liens.entrees.vecteur();
    const porte = this.carte.maisons.find((m) => Math.abs(this.hero.x - m.porte.x * TUILE - 8) < 12 && Math.abs(this.hero.y - (m.porte.y + 0.6) * TUILE) < 14);
    // Vers une porte, le héros se recentre : inutile de viser au pixel près.
    if (porte && v[1] < 0) this.hero.sprite.x += Phaser.Math.Clamp(porte.porte.x * TUILE + 8 - this.hero.x, -1, 1);
    const vitesse = VITESSE * (this.outils.has("bottes") ? 1.4 : 1);
    const bouge = this.hero.marcher(v, dt, temps, this.bloque, vitesse);

    if (bouge) this.trace.push({ x: this.hero.x, y: this.hero.y });
    if (this.trace.length > 14) {
      const p = this.trace.shift()!;
      this.ami?.setFlipX(p.x < this.ami.x).setPosition(p.x, p.y);
    }
    this.ami?.setDepth(this.ami.y - 1);

    const dansLaPorte = porte && !this.passe && Math.floor(this.hero.x / TUILE) === porte.porte.x && this.hero.y + 4 < (porte.porte.y + 1) * TUILE - 2;
    if (dansLaPorte) this.entrer(porte.domaine, porte.porte);
    if (!this.passe) {
      this.errants.bouger(temps, dt, this.bloque, this.hero, (z) => this.liens.monstre(z));
      this.observer();
    }
    const cam = this.cameras.main;
    this.trier(dt, cam.worldView);
    this.ambiance.bouger(temps, dt, cam.worldView);
    this.liens.image(this.hero.x, this.hero.y, { x: cam.worldView.x, y: cam.worldView.y, zoom: cam.zoom, largeur: this.scale.width, hauteur: this.scale.height });
  }

  /** Ne dessine que ce qui est près de l'écran : la carte reste fluide sur tablette. */
  private trier(dt: number, vue: Phaser.Geom.Rectangle) {
    this.trie -= dt;
    if (this.trie > 0 || !vue.width) return;
    this.trie = 150;
    // Retirées de la liste d'affichage, et non seulement masquées : Phaser n'a plus à les trier à chaque image.
    for (const s of this.decor) {
      const pres = s.x > vue.x - 80 && s.x < vue.right + 40 && s.y > vue.y - 80 && s.y < vue.bottom + 40;
      if (pres === !!s.displayList) continue;
      if (pres) s.addToDisplayList().addToUpdateList();
      else s.removeFromDisplayList().removeFromUpdateList();
    }
  }

  private observer() {
    const x = this.hero.x, y = this.hero.y + 3;
    const zone = zoneDe(Math.floor(x / TUILE), Math.floor(y / TUILE));
    if (zone !== this.zone) {
      this.zone = zone;
      this.ambiance.region(zone);
      this.liens.region(zone);
    }
    let cible: Cible = null;
    let meilleure = 13; // distance au bord
    const voir = (r: { x: number; y: number; w: number; h: number }, c: Cible) => {
      const d = Math.hypot(Math.max(r.x * TUILE - x, 0, x - (r.x + r.w) * TUILE), Math.max(r.y * TUILE - y, 0, y - (r.y + r.h) * TUILE));
      if (d >= meilleure) return;
      meilleure = d;
      cible = c;
    };
    for (const p of this.carte.personnages) voir(p, { type: "pnj", personnage: p });
    for (const o of this.obstacles.keys()) voir(o, { type: "obstacle", obstacle: o });
    const b = this.carte.boutique;
    if (!cible && Math.hypot(b.x * TUILE + 8 - x, b.y * TUILE + 8 - y) < 18) cible = { type: "boutique" };
    for (const m of this.carte.maisons) if (!cible && Math.hypot(m.porte.x * TUILE + 8 - x, (m.porte.y + 1) * TUILE + 8 - y) < 22) cible = { type: "maison", domaine: m.domaine };
    if (cleCible(cible) !== cleCible(this.cible)) {
      this.cible = cible;
      this.liens.proche(cible);
    }
  }
}

/** Démarre Phaser dans `parent`, redimensionné avec la fenêtre, pixels nets. */
export function lancerMonde(parent: HTMLElement, liens: Liens) {
  const scene = new Monde(liens);
  const jeu = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    pixelArt: true,
    backgroundColor: "#140f17",
    scale: { mode: Phaser.Scale.RESIZE, width: "100%", height: "100%" },
    audio: { noAudio: true },
    banner: false,
    input: { keyboard: false },
    scene,
  });
  return { jeu, scene };
}
