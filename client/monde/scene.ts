/** La scène Phaser : carte, héros, compagnon, personnages, monstres et épée. */
import Phaser from "phaser";
import type { Position, QuestStatus, Zone } from "../../shared/contract";
import { lignesDe, reduit } from "../dom";
import { son } from "../son";
import { BOSS } from "./boss";
import { type Carte, construireCarte, H, idx, L, type Personnage, TUILE, zoneDe } from "./carte";
import { avancer, COLONNE, collision, type Direction, directionDe, VECTEUR, zoomEntier } from "./deplacement";
import type { Entrees } from "./entrees";
import { EAU, MODELES, type Planche } from "./tuiles";

export type Cible = { type: "pnj"; personnage: Personnage } | { type: "boutique" } | null;
export type Liens = {
  entrees: Entrees;
  skin: string;
  compagnon?: string;
  position?: Position;
  pret(): void;
  proche(c: Cible): void;
  region(z: Zone): void;
  monstre(z: Zone): void;
  /** Appelé à chaque image, pour la mini-carte et la flèche. */
  image(x: number, y: number, ecran: { x: number; y: number; zoom: number; largeur: number; hauteur: number }): void;
};

const PLANCHES: Record<Planche, string> = { nature: "TilesetNature", house: "TilesetHouse", element: "TilesetElement", water: "TilesetWater" };
const MONSTRES: Record<Exclude<Zone, "village">, string[]> = {
  foret: ["Mushroom", "Snake", "Owl"], montagne: ["Slime", "Spirit", "Mole"], ruines: ["Skull", "Snake", "Mole"], port: ["Octopus", "KappaGreen", "Slime2"],
};
const VITESSE = 82; // pixels du monde par seconde
type Monstre = { s: Phaser.GameObjects.Sprite; cle: string; zone: Zone; ox: number; oy: number; dx: number; dy: number; change: number; retour: number };

export class Monde extends Phaser.Scene {
  readonly carte: Carte = construireCarte();
  private hero!: Phaser.GameObjects.Sprite;
  private ami?: Phaser.GameObjects.Sprite;
  private skin: string;
  private compagnon?: string;
  private epee!: Phaser.GameObjects.Rectangle;
  private monstres: Monstre[] = [];
  private marques = new Map<string, Phaser.GameObjects.Image>();
  private buissons = new Map<number, Phaser.GameObjects.Image>();
  private trace: { x: number; y: number }[] = [];
  private direction: Direction = "bas";
  private coup = 0;
  private repit = 0;
  private zone?: Zone;
  private cible: Cible = null;
  private pretes = false;
  private statuts = new Map<string, { statut: QuestStatus; suivie: boolean }>();

  constructor(private readonly liens: Liens) {
    super("monde");
    this.skin = liens.skin;
  }

  preload() {
    this.load.image("floor", "/assets/tilesets/TilesetFloor.png");
    for (const [cle, fichier] of Object.entries(PLANCHES)) this.load.image(cle, `/assets/tilesets/${fichier}.png`);
    for (const p of this.carte.personnages) {
      if (p.boss) this.load.spritesheet(p.pnj, `/assets/boss/${p.pnj}/Idle.png`, { frameWidth: BOSS[p.pnj][0], frameHeight: BOSS[p.pnj][1] });
      else this.chargerHeros(p.pnj);
    }
    this.chargerHeros(this.liens.skin);
    if (this.liens.compagnon) this.chargerAnimal(this.liens.compagnon);
    for (const nom of new Set(Object.values(MONSTRES).flat())) this.load.spritesheet(`m-${nom}`, `/assets/monstres/${nom}/Sprite.png`, { frameWidth: 16, frameHeight: 16 });
  }

  private chargerHeros(cle: string) {
    if (!this.textures.exists(`h-${cle}`)) this.load.spritesheet(`h-${cle}`, `/assets/heros/${cle}/SpriteSheet.png`, { frameWidth: 16, frameHeight: 16 });
  }
  private chargerAnimal(cle: string) {
    if (!this.textures.exists(`a-${cle}`)) this.load.spritesheet(`a-${cle}`, `/assets/animaux/${cle}/SpriteSheet.png`, { frameWidth: 16, frameHeight: 16 });
  }

  create() {
    this.dessinerSol();
    this.dessinerDecor();
    this.creerTexturesMarques();
    for (const p of this.carte.personnages) this.creerPersonnage(p);
    for (const m of this.carte.monstres) this.creerMonstre(m.zone, m.x, m.y);

    const depart = this.positionSure(this.liens.position);
    this.hero = this.add.sprite(depart.x, depart.y, `h-${this.liens.skin}`, 0);
    this.epee = this.add.rectangle(0, 0, 3, 12, 0xfff4c2).setStrokeStyle(1, 0x5a3b1e).setVisible(false);
    this.changerCompagnon(this.liens.compagnon);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, L * TUILE, H * TUILE);
    cam.startFollow(this.hero, true);
    cam.roundPixels = true;
    this.cadrer();
    this.scale.on("resize", () => this.cadrer());
    this.pretes = true;
    for (const [pnj, m] of this.statuts) this.appliquerMarque(pnj, m.statut, m.suivie);
    this.liens.pret();
  }

  private cadrer() {
    this.cameras.main.setZoom(zoomEntier(this.scale.width, this.scale.height));
  }

  private positionSure(p?: Position) {
    // Les buissons coupés repoussent : un héros posé dedans resterait coincé.
    if (p && !collision(p.x, p.y, this.bloque)) return p;
    return { x: this.carte.depart.x * TUILE + 8, y: this.carte.depart.y * TUILE + 8 };
  }

  private bloque = (x: number, y: number) => x < 0 || y < 0 || x >= L || y >= H || this.carte.murs[idx(x, y)] === 1 || this.buissons.has(idx(x, y));

  private dessinerSol() {
    const map = this.make.tilemap({ width: L, height: H, tileWidth: TUILE, tileHeight: TUILE });
    const jeux = [map.addTilesetImage("floor", "floor", 16, 16, 0, 0, 1)!, map.addTilesetImage("water", "water", 16, 16, 0, 0, EAU + 1)!];
    const couche = map.createBlankLayer("sol", jeux)!;
    this.carte.sols.forEach((t, i) => couche.putTileAt(t + 1, i % L, Math.floor(i / L)));
    couche.setDepth(-10);
  }

  private image(nom: keyof typeof MODELES, x: number, y: number) {
    const m = MODELES[nom];
    const tex = this.textures.get(m.planche);
    if (!tex.has(nom)) tex.add(nom, 0, m.c * TUILE, m.r * TUILE, m.w * TUILE, m.h * TUILE);
    const bas = (y + m.h) * TUILE;
    return this.add.image(x * TUILE, y * TUILE, m.planche, nom).setOrigin(0).setDepth(m.solide ? bas - 8 : -5);
  }

  private dessinerDecor() {
    for (const o of this.carte.objets) this.image(o.nom, o.x, o.y);
    for (const b of this.carte.buissons) this.buissons.set(idx(b.x, b.y), this.image("buisson", b.x, b.y));
  }

  private creerPersonnage(p: Personnage) {
    const x = (p.x + p.w / 2) * TUILE, pieds = (p.y + p.h) * TUILE;
    let haut = pieds - TUILE;
    if (p.boss) {
      const [, hauteur, n] = BOSS[p.pnj];
      const s = this.add.sprite(x, pieds + 4, p.pnj, 0).setOrigin(0.5, 1).setDepth(pieds - 8);
      this.anims.create({ key: p.pnj, frames: this.anims.generateFrameNumbers(p.pnj, { start: 0, end: n - 1 }), frameRate: 6, repeat: -1 });
      if (!reduit()) s.play(p.pnj);
      haut = pieds - Math.min(hauteur, 56) + 4;
    } else this.add.sprite(x, pieds - 8, `h-${p.pnj}`, 0).setDepth(pieds - 8);
    const marque = this.add.image(x, haut - 9, "marque-disponible").setDepth(100000).setVisible(false);
    this.marques.set(p.pnj, marque);
    if (!reduit()) this.tweens.add({ targets: marque, y: marque.y - 3, duration: 600, yoyo: true, repeat: -1 });
  }

  /** Les marques diffèrent par leur forme, pas seulement par leur couleur. */
  private creerTexturesMarques() {
    const dessiner = (cle: string, fond: number, motif: (g: Phaser.GameObjects.Graphics) => void, forme: "rond" | "carre") => {
      const g = this.make.graphics({}, false);
      g.fillStyle(0x1a1423);
      if (forme === "rond") g.fillCircle(8, 8, 8).fillStyle(fond).fillCircle(8, 8, 6.5);
      else g.fillRect(1, 1, 14, 14).fillStyle(fond).fillRect(2.5, 2.5, 11, 11);
      motif(g);
      g.generateTexture(cle, 16, 16);
      g.destroy();
    };
    dessiner("marque-disponible", 0xffd23f, (g) => g.fillStyle(0x1a1423).fillRect(7, 3, 2, 7).fillRect(7, 11, 2, 2), "rond");
    dessiner("marque-verrouillee", 0xb9b6c3, (g) => g.lineStyle(1.5, 0x1a1423).strokeRect(6, 4, 4, 5).fillStyle(0x1a1423).fillRect(4, 8, 8, 5), "carre");
    dessiner("marque-reussie", 0x7ee081, (g) => g.lineStyle(2, 0x1a1423).beginPath().moveTo(4, 8).lineTo(7, 11).lineTo(12, 5).strokePath(), "rond");
    const g = this.make.graphics({}, false);
    const points = Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 ? 4 : 9, a = (i * Math.PI) / 5 - Math.PI / 2;
      return new Phaser.Math.Vector2(10 + r * Math.cos(a), 10 + r * Math.sin(a));
    });
    g.fillStyle(0xffd23f).fillPoints(points, true).lineStyle(1.5, 0x1a1423).strokePoints(points, true);
    g.generateTexture("marque-suivie", 20, 20);
    g.destroy();
  }

  private creerMonstre(zone: Zone, x: number, y: number) {
    if (zone === "village") return;
    const noms = MONSTRES[zone];
    const cle = `m-${noms[this.monstres.length % noms.length]}`;
    if (!this.anims.exists(cle)) this.anims.create({ key: cle, frames: this.anims.generateFrameNumbers(cle, { frames: [0, 4, 8, 12] }), frameRate: 6, repeat: -1 });
    const px = x * TUILE + 8, py = y * TUILE + 8;
    const s = this.add.sprite(px, py, cle, 0).play(cle);
    this.monstres.push({ s, cle, zone, ox: px, oy: py, dx: 0, dy: 0, change: 0, retour: 0 });
  }

  changerSkin(skin: string) {
    this.skin = skin;
    const poser = () => {
      // Une tenue chargée en retard ne remplace pas celle choisie depuis.
      if (this.skin === skin) this.hero.setTexture(`h-${skin}`, COLONNE[this.direction]);
    };
    if (this.textures.exists(`h-${skin}`)) return poser();
    this.load.once(`filecomplete-spritesheet-h-${skin}`, poser);
    this.chargerHeros(skin);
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
    this.chargerAnimal(cle);
    this.load.start();
  }

  marquer(pnj: string, statut: QuestStatus, suivie: boolean) {
    this.statuts.set(pnj, { statut, suivie });
    if (this.pretes) this.appliquerMarque(pnj, statut, suivie);
  }
  private appliquerMarque(pnj: string, statut: QuestStatus, suivie: boolean) {
    this.marques.get(pnj)?.setTexture(suivie ? "marque-suivie" : `marque-${statut}`).setVisible(true);
  }

  /** Action du héros quand personne n'est à portée : un coup d'épée. */
  frapper() {
    if (this.coup > 0) return;
    this.coup = 220;
    son("Sword");
    const [vx, vy] = VECTEUR[this.direction];
    const x = this.hero.x + vx * 11, y = this.hero.y + vy * 11 + 2;
    this.epee.setPosition(x, y).setAngle(vx ? 90 : 0).setDepth(this.hero.depth + (vy < 0 ? -1 : 1)).setVisible(true);
    // L'épée touche la case devant et ses deux voisines de côté.
    for (const lateral of [-8, 0, 8]) {
      const i = Math.floor((this.hero.x + vx * 14 + vy * lateral) / TUILE), j = Math.floor((this.hero.y + 3 + vy * 14 + vx * lateral) / TUILE);
      const b = this.buissons.get(idx(i, j));
      if (!b) continue;
      this.buissons.delete(idx(i, j));
      this.feuilles(i * TUILE + 8, j * TUILE + 8);
      b.destroy();
    }
  }

  private feuilles(x: number, y: number) {
    if (reduit()) return;
    for (let n = 0; n < 6; n++) {
      const f = this.add.rectangle(x, y, 3, 3, 0x4f8a2e).setDepth(99999);
      const a = (n * Math.PI) / 3;
      this.tweens.add({ targets: f, x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14, alpha: 0, duration: 300, onComplete: () => f.destroy() });
    }
  }

  get hposition(): Position {
    return { x: Math.round(this.hero?.x ?? 0), y: Math.round(this.hero?.y ?? 0) };
  }
  get buissonsRestants() {
    return this.buissons.size;
  }

  /** Pose le héros sur une case (accès de test et retour d'épreuve). */
  placer(cx: number, cy: number, direction: Direction = "bas") {
    this.hero.setPosition(cx * TUILE + 8, cy * TUILE + 6);
    this.direction = direction;
    this.hero.setFrame(COLONNE[direction]);
    this.trace = [];
    this.ami?.setPosition(this.hero.x, this.hero.y + (direction === "haut" ? 14 : -10));
    this.repit = 2000;
  }

  update(temps: number, delta: number) {
    const dt = Math.min(delta, 50);
    let [dx, dy] = this.liens.entrees.vecteur();
    if (this.coup > 0) {
      this.coup -= dt;
      dx = dy = 0;
      if (this.coup <= 0) this.epee.setVisible(false);
    }
    const n = Math.hypot(dx, dy) || 1;
    const pas = (VITESSE * dt) / 1000;
    this.direction = directionDe(dx, dy, this.direction);
    const avant = { x: this.hero.x, y: this.hero.y };
    const apres = avancer(avant.x, avant.y, (dx / n) * pas, (dy / n) * pas, this.bloque);
    this.hero.setPosition(apres.x, apres.y);
    const bouge = apres.x !== avant.x || apres.y !== avant.y;
    const col = COLONNE[this.direction];
    const lignes = lignesDe(this.skin);
    const marche = bouge ? (Math.floor(temps / 130) % Math.min(4, lignes)) * 4 + col : col;
    this.hero.setFrame(this.coup > 0 && lignes > 4 ? 16 + col : marche).setDepth(apres.y);

    if (bouge) this.trace.push({ x: apres.x, y: apres.y });
    if (this.trace.length > 14) {
      const p = this.trace.shift()!;
      this.ami?.setFlipX(p.x < this.ami.x).setPosition(p.x, p.y);
    }
    this.ami?.setDepth(this.ami.y - 1);

    this.bougerMonstres(temps, dt);
    this.observer();
    const cam = this.cameras.main;
    this.liens.image(this.hero.x, this.hero.y, { x: cam.worldView.x, y: cam.worldView.y, zoom: cam.zoom, largeur: this.scale.width, hauteur: this.scale.height });
  }

  private bougerMonstres(temps: number, dt: number) {
    this.repit -= dt;
    for (const m of this.monstres) {
      if (!m.s.visible) {
        if (temps > m.retour) m.s.setVisible(true).setPosition(m.ox, m.oy);
        continue;
      }
      if (temps > m.change) {
        const loin = Math.hypot(m.s.x - m.ox, m.s.y - m.oy) > 40;
        const a = loin ? Math.atan2(m.oy - m.s.y, m.ox - m.s.x) : Math.random() * Math.PI * 2;
        const repos = !loin && Math.random() < 0.3;
        m.dx = repos ? 0 : Math.cos(a);
        m.dy = repos ? 0 : Math.sin(a);
        m.change = temps + 800 + Math.random() * 1400;
      }
      const p = avancer(m.s.x, m.s.y, (m.dx * 22 * dt) / 1000, (m.dy * 22 * dt) / 1000, this.bloque);
      m.s.setPosition(p.x, p.y).setDepth(p.y);
      if (this.repit <= 0 && Math.hypot(p.x - this.hero.x, p.y - this.hero.y) < 11) {
        m.s.setVisible(false);
        m.retour = temps + 60000;
        this.repit = 4000;
        this.liens.monstre(m.zone);
      }
    }
  }

  private observer() {
    const x = this.hero.x, y = this.hero.y + 3;
    const zone = zoneDe(Math.floor(x / TUILE), Math.floor(y / TUILE));
    if (zone !== this.zone) {
      this.zone = zone;
      this.liens.region(zone);
    }
    let cible: Cible = null;
    let meilleure = 13; // distance au bord du personnage
    for (const p of this.carte.personnages) {
      const d = Math.hypot(Math.max(p.x * TUILE - x, 0, x - (p.x + p.w) * TUILE), Math.max(p.y * TUILE - y, 0, y - (p.y + p.h) * TUILE));
      if (d < meilleure) {
        meilleure = d;
        cible = { type: "pnj", personnage: p };
      }
    }
    const b = this.carte.boutique;
    if (!cible && Math.hypot(b.x * TUILE + 8 - x, b.y * TUILE + 8 - y) < 18) cible = { type: "boutique" };
    const cle = (c: Cible) => (c?.type === "pnj" ? c.personnage.pnj : c?.type);
    if (cle(cible) !== cle(this.cible)) {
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
    backgroundColor: "#1d2b1f",
    scale: { mode: Phaser.Scale.RESIZE, width: "100%", height: "100%" },
    audio: { noAudio: true },
    banner: false,
    input: { keyboard: false },
    scene,
  });
  return { jeu, scene };
}
