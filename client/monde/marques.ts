/** Les marques au-dessus des personnages : elles diffèrent par leur forme, pas seulement par leur couleur. */
import Phaser from "phaser";

export function creerTexturesMarques(scene: Phaser.Scene) {
  const dessiner = (cle: string, fond: number, motif: (g: Phaser.GameObjects.Graphics) => void, forme: "rond" | "carre") => {
    const g = scene.make.graphics({}, false);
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
  // hors programme : un simple tiret, discret, sans rien de raté
  dessiner("marque-hors_programme", 0xe6e0cf, (g) => g.fillStyle(0x6b6558).fillRect(4, 7, 8, 2), "rond");
  const g = scene.make.graphics({}, false);
  const points = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 4 : 9, a = (i * Math.PI) / 5 - Math.PI / 2;
    return new Phaser.Math.Vector2(10 + r * Math.cos(a), 10 + r * Math.sin(a));
  });
  g.fillStyle(0xffd23f).fillPoints(points, true).lineStyle(1.5, 0x1a1423).strokePoints(points, true);
  g.generateTexture("marque-suivie", 20, 20);
  g.destroy();
}
