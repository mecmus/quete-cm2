/** La scène d'une salle : un professeur, ses meubles, et la porte pour ressortir. */
import Phaser from "phaser";
import { PROFESSEURS, type Domaine } from "../../shared/professeurs";
import { reduit } from "../dom";
import { surCase } from "./acces";
import { TUILE } from "./carte";
import { Heros } from "./heros";
import { AU_SOL, ENTREE, MEUBLES, mursSalle, PROF, SALLE, SALLES, SORTIE, type Salle } from "./interieurs";
import { objet, tapis, type Objet } from "./pixels";
import type { Monde } from "./scene";

const W = SALLE.w * TUILE, H = SALLE.h * TUILE;

export class Piece extends Phaser.Scene {
  private domaine!: Domaine;
  private monde!: Monde;
  private skin!: string;
  private hero!: Heros;
  private bloque!: (x: number, y: number) => boolean;
  private proche = false;
  private sortant = false;

  constructor() {
    super("piece");
  }

  init(d: { domaine: Domaine; monde: Monde; skin: string }) {
    ({ domaine: this.domaine, monde: this.monde, skin: this.skin } = d);
    this.proche = this.sortant = false;
  }

  create() {
    const salle = SALLES[this.domaine];
    this.bloque = mursSalle(this.domaine);
    this.peindre(salle);
    this.meubler(salle);
    const prof = PROFESSEURS.find((p) => p.domaine === this.domaine)!;
    const { x, y } = surCase(PROF.x, PROF.y);
    this.add.image(x, y + 9, "ombre").setDepth(y - 1);
    const s = this.add.sprite(x, y + 2, `h-${prof.sprite}`, 0).setDepth(y);
    if (!reduit()) this.tweens.add({ targets: s, y: s.y - 1, duration: 700, yoyo: true, repeat: -1 });
    const depart = surCase(ENTREE.x, ENTREE.y);
    this.hero = new Heros(this, depart.x, depart.y, this.skin);
    this.hero.placer(depart.x, depart.y, "haut");

    this.cadrer();
    this.scale.on("resize", this.cadrer, this);
    this.events.once("shutdown", () => this.scale.off("resize", this.cadrer, this));
    if (!reduit()) this.cameras.main.fadeIn(220);
  }

  /** La salle entière, au plus grand zoom qui laisse voir le bandeau et le nom de la salle au-dessus d'elle. */
  private cadrer() {
    const cam = this.cameras.main;
    const { width, height } = this.scale;
    // Sous le nom de la salle ; en écran bas, la place manque : le nom passe sur le haut du mur.
    const haut = this.monde.liens.marge() + (height > 560 ? 52 : 0);
    // Par quarts de pas, et les murs des côtés peuvent déborder un peu : la salle remplit la largeur d'une tablette debout.
    const zoom = Math.max(1.5, Math.floor(Math.min(width / (W - 10), (height - haut - 4) / H) * 4) / 4);
    cam.setZoom(zoom);
    cam.roundPixels = true;
    // En hauteur, la salle reste au tiers haut : les commandes tactiles sont en dessous.
    const libre = Math.max(0, height - haut - H * zoom);
    const dessus = haut + libre * (height > width ? 0.3 : 0.5);
    cam.centerOn(W / 2, (height / 2 - dessus) / zoom);
  }

  /** Sol, murs et porte, peints dans une image. */
  private peindre(salle: Salle) {
    const cle = `salle-${this.domaine}`;
    if (!this.textures.exists(cle)) {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const g = c.getContext("2d")!;
      const source = (k: string) => this.textures.get(k).getSourceImage() as CanvasImageSource;
      const [planche, sx, sy] = salle.sol === "plancher" ? ["water", 1, 13] : ["interieur", ...salle.sol];
      for (let y = 2; y < SALLE.h - 1; y++) for (let x = 0; x < SALLE.w; x++) g.drawImage(source(planche as string), +sx * TUILE, +sy * TUILE, TUILE, TUILE, x * TUILE, y * TUILE, TUILE, TUILE);
      const rect = (teinte: string, x: number, y: number, w: number, h: number) => ((g.fillStyle = teinte), g.fillRect(x, y, w, h));
      // le mur du fond et ses lambris
      rect(salle.mur, 0, 0, W, 32);
      for (let x = 0; x < W; x += 16) rect("rgba(0,0,0,0.16)", x, 3, 1, 20);
      for (let x = 8; x < W; x += 16) rect("rgba(255,255,255,0.12)", x, 3, 1, 20);
      rect("#8a5a34", 0, 23, W, 8);
      rect("#b5773f", 0, 23, W, 2);
      rect("#4d2f18", 0, 31, W, 1);
      rect("rgba(20,10,20,0.28)", 0, 32, W, 4);
      // les murs des côtés et du bas, percés de la porte
      for (const [x, y, w, h] of [[0, 0, W, 3], [0, 0, 7, H], [W - 7, 0, 7, H], [0, H - TUILE, W, TUILE]]) {
        rect("#4d2f18", x, y, w, h);
        rect("#8a5a34", x + 1, y + 1, w - 2, Math.min(h - 2, 5));
      }
      rect("#140f17", SORTIE.x * TUILE - 2, H - TUILE, TUILE + 4, TUILE);
      rect("#c8313e", SORTIE.x * TUILE, H - TUILE - 6, TUILE, 9);
      rect("#ffc531", SORTIE.x * TUILE + 2, H - TUILE - 4, TUILE - 4, 1);
      g.drawImage(tapis(this.domaine, salle.mur), 5 * TUILE, 4 * TUILE);
      this.textures.addCanvas(cle, c);
    }
    this.add.image(0, 0, cle).setOrigin(0).setDepth(-20);
  }

  private meubler(salle: Salle) {
    for (const [nom, x, y] of salle.meubles) {
      if (nom in MEUBLES) {
        const m = MEUBLES[nom as keyof typeof MEUBLES];
        const tex = this.textures.get(m.planche);
        const cadre = `meuble-${nom}`;
        if (!tex.has(cadre)) tex.add(cadre, 0, m.c * TUILE, m.r * TUILE, m.w * TUILE, m.h * TUILE);
        this.add.image(x * TUILE, y * TUILE, m.planche, cadre).setOrigin(0).setDepth((y + m.h) * TUILE - 8);
        continue;
      }
      const cle = `objet-${nom}-${this.domaine}`;
      if (!this.textures.exists(cle)) this.textures.addCanvas(cle, objet(nom as Objet, this.domaine));
      const sol = AU_SOL[nom as Objet];
      // au sol : posé sur ses pieds ; au mur : accroché sous le plafond
      const im = this.add.image(x * TUILE, y * TUILE + (sol ? 0 : nom === "tableau" ? 2 : 5), cle).setOrigin(0).setDepth(sol ? (y + sol[1]) * TUILE - 8 : -15);
      if (nom === "tableau") im.x += ((3 * TUILE - im.width) / 2) | 0;
    }
  }

  update(temps: number, delta: number) {
    if (this.sortant) return;
    if (this.hero.skin !== this.monde.tenue) {
      this.hero.skin = this.monde.tenue;
      this.hero.sprite.setTexture(`h-${this.hero.skin}`);
    }
    this.hero.marcher(this.monde.liens.entrees.vecteur(), Math.min(delta, 50), temps, this.bloque, this.monde.allure);
    const p = surCase(PROF.x, PROF.y);
    const proche = Math.hypot(this.hero.x - p.x, this.hero.y - p.y) < 30;
    if (proche !== this.proche) {
      this.proche = proche;
      this.monde.liens.proche(proche ? { type: "prof", domaine: this.domaine } : null);
    }
    if (this.hero.y + 4 > SORTIE.y * TUILE + 1) {
      this.sortant = true;
      this.monde.liens.proche(null);
      if (reduit()) return this.monde.sortir();
      this.cameras.main.fadeOut(180);
      this.cameras.main.once("camerafadeoutcomplete", () => this.monde.sortir());
    }
  }

  /** Accès de test : la position du héros dans la salle. */
  get position() {
    return { x: Math.round(this.hero.x), y: Math.round(this.hero.y) };
  }
}
