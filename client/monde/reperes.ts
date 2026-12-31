/** Mini-carte et flèche vers la quête suivie. */
import { h } from "../dom";
import { type Carte, H, L, TUILE, zoneDe } from "./carte";
import { EAU, MODELES, SOLS } from "./tuiles";

const COULEURS = { village: "#aebb3c", foret: "#4f7d2a", montagne: "#eef0f6", ruines: "#e8a25a", port: "#f3c9a4" };

export function miniCarte(carte: Carte, ouvrir: () => void) {
  const fond = h("canvas", { width: L, height: H });
  const g = fond.getContext("2d")!;
  carte.sols.forEach((t, i) => {
    const x = i % L, y = Math.floor(i / L), zone = zoneDe(x, y);
    const chemin = t !== SOLS[zone].uni && !SOLS[zone].decor.includes(t);
    g.fillStyle = t >= EAU ? (carte.murs[i] ? "#4aa8cf" : "#b5652f") : chemin ? "#8a5a34" : COULEURS[zone];
    g.fillRect(x, y, 1, 1);
  });
  g.fillStyle = "#2f4a2a";
  for (const o of carte.objets) {
    const s = MODELES[o.nom];
    if ("solide" in s && s.solide) g.fillRect(o.x + s.solide[0], o.y + s.solide[1], s.solide[2], s.solide[3]);
  }

  const toile = h("canvas", { width: L * 2, height: H * 2 });
  const dessin = toile.getContext("2d")!;
  const el = h("button", { type: "button", class: "mini-carte", "aria-label": "Mini-carte. Ouvrir le journal des quêtes.", onclick: ouvrir }, toile);
  const fleche = h("div", { class: "fleche-quete", hidden: true }, h("span", { class: "pointe", "aria-hidden": "true" }, "➤"), h("span", { class: "nom" }));
  let cible: { x: number; y: number; nom: string } | undefined;
  let dernier = 0;

  function losange(x: number, y: number, r: number, couleur: string) {
    dessin.beginPath();
    dessin.moveTo(x, y - r);
    dessin.lineTo(x + r, y);
    dessin.lineTo(x, y + r);
    dessin.lineTo(x - r, y);
    dessin.closePath();
    dessin.fillStyle = couleur;
    dessin.fill();
    dessin.lineWidth = 2;
    dessin.strokeStyle = "#111";
    dessin.stroke();
  }

  return {
    el,
    fleche,
    viser(c: typeof cible) {
      cible = c;
      (fleche.querySelector(".nom") as HTMLElement).textContent = c?.nom ?? "";
    },
    /** Héros en pixels du monde ; `vue` décrit ce que montre la caméra. */
    maj(x: number, y: number, vue: { x: number; y: number; zoom: number; largeur: number; hauteur: number }) {
      if (performance.now() - dernier < 80) return;
      dernier = performance.now();
      dessin.imageSmoothingEnabled = false;
      dessin.drawImage(fond, 0, 0, L * 2, H * 2);
      // le héros : un rond ; la quête suivie : un losange
      dessin.beginPath();
      dessin.arc((x / TUILE) * 2, (y / TUILE) * 2, 4, 0, 7);
      dessin.fillStyle = "#e8283c";
      dessin.fill();
      dessin.lineWidth = 2;
      dessin.strokeStyle = "#fff";
      dessin.stroke();
      if (!cible) return void (fleche.hidden = true);
      losange(cible.x * 2, cible.y * 2, 6, "#ffd23f");

      const ex = (cible.x * TUILE - vue.x) * vue.zoom, ey = (cible.y * TUILE - vue.y) * vue.zoom;
      const visible = ex > 0 && ey > 0 && ex < vue.largeur && ey < vue.hauteur;
      fleche.hidden = visible;
      if (visible) return;
      const cx = vue.largeur / 2, cy = vue.hauteur / 2, a = Math.atan2(ey - cy, ex - cx);
      // La flèche tourne sur une ellipse, à l'écart des boutons des bords.
      fleche.style.left = `${cx + Math.cos(a) * Math.max(40, cx - 80)}px`;
      fleche.style.top = `${cy + Math.sin(a) * Math.max(40, cy - 170)}px`;
      (fleche.querySelector(".pointe") as HTMLElement).style.rotate = `${a}rad`;
    },
  };
}
