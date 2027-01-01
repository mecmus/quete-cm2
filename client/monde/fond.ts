/** Le sol, peint une seule fois dans une grande image : transitions douces, chemins, eau, falaises et ombres. */
import type Phaser from "phaser";
import { type Carte, dedans, grain, H, idx, L, SOL, TUILE, zoneDe, zonePeinte } from "./carte";
import { ILE, plan, PLACE, PONTON, SECRETS, EAUX } from "./lieux";
import { MODELES, raccord, RIVES, SOLS } from "./tuiles";

type Source = CanvasImageSource;
type Dessin = CanvasRenderingContext2D;

function toile(w: number, h: number): Dessin {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d", { willReadFrequently: true })!;
}

const tuile = (g: Dessin, img: Source, c: number, r: number, x: number, y: number) => g.drawImage(img, c * TUILE, r * TUILE, TUILE, TUILE, x * TUILE, y * TUILE, TUILE, TUILE);

const couleur = (img: Source, c: number, r: number) => {
  const g = toile(TUILE, TUILE);
  tuile(g, img, c, r, 0, 0);
  const [R, V, B] = g.getImageData(8, 8, 1, 1).data;
  return [R, V, B] as const;
};

/** Un bloc de raccords dont la couleur de fond devient transparente : il se pose sur n'importe quel sol. */
function detourer(img: Source, bloc: [number, number], fond: [number, number]): HTMLCanvasElement {
  const g = toile(11 * TUILE, 5 * TUILE);
  g.drawImage(img, bloc[0] * TUILE, bloc[1] * TUILE, 11 * TUILE, 5 * TUILE, 0, 0, 11 * TUILE, 5 * TUILE);
  const [R, V, B] = couleur(img, ...fond);
  const d = g.getImageData(0, 0, 11 * TUILE, 5 * TUILE);
  for (let i = 0; i < d.data.length; i += 4) if (d.data[i] === R && d.data[i + 1] === V && d.data[i + 2] === B) d.data[i + 3] = 0;
  g.putImageData(d, 0, 0);
  return g.canvas;
}

/** Herbe, neige et sable : la frontière entre deux régions est irrégulière et piquetée. */
/** La région peinte sur chaque carré de 2 pixels : un grain aléatoire mêle les deux sols à la frontière. */
const zoneDuPoint = (x: number, y: number, i: number, j: number) => {
  const px = x * TUILE + i, py = y * TUILE + j;
  return zonePeinte(x + (i + 1) / TUILE + (grain(px, py) - 0.5) * 0.7, y + (j + 1) / TUILE + (grain(py, px) - 0.5) * 0.7);
};
const melee = (x: number, y: number) => {
  const z = zonePeinte(x + 0.5, y + 0.5);
  return [[-0.4, -0.4], [1.4, -0.4], [-0.4, 1.4], [1.4, 1.4]].some(([i, j]) => zonePeinte(x + i, y + j) !== z);
};

function peindreHerbe(g: Dessin, floor: Source) {
  const teintes = Object.fromEntries(Object.entries(SOLS).map(([z, s]) => [z, `rgb(${couleur(floor, ...s.uni).join()})`]));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++) {
      const s = SOLS[zonePeinte(x + 0.5, y + 0.5)];
      const [c, r] = grain(x, y) < 0.16 ? s.decor[Math.floor(grain(y, x) * s.decor.length)] : s.uni;
      tuile(g, floor, c, r, x, y);
      if (!melee(x, y)) continue;
      for (let j = 0; j < TUILE; j += 2)
        for (let i = 0; i < TUILE; i += 2) {
          g.fillStyle = teintes[zoneDuPoint(x, y, i, j)];
          g.fillRect(x * TUILE + i, y * TUILE + j, 2, 2);
        }
    }
}

/** La terre du chemin change de teinte aussi doucement que l'herbe. */
function peindreChemin(g: Dessin, chemins: Record<string, Source>, [c, r]: [number, number], x: number, y: number) {
  if (!melee(x, y)) return void tuile(g, chemins[zonePeinte(x + 0.5, y + 0.5)], c, r, x, y);
  for (let j = 0; j < TUILE; j += 2)
    for (let i = 0; i < TUILE; i += 2) g.drawImage(chemins[zoneDuPoint(x, y, i, j)], c * TUILE + i, r * TUILE + j, 2, 2, x * TUILE + i, y * TUILE + j, 2, 2);
}

function peindreEauEtChemins(g: Dessin, carte: Carte, floor: Source, water: Source) {
  const rives = Object.fromEntries(Object.entries(RIVES).map(([nom, r]) => [nom, detourer(water, r.bloc, r.fond)]));
  const chemins = Object.fromEntries(Object.entries(SOLS).map(([z, s]) => [z, detourer(floor, s.chemin, [s.chemin[0], s.chemin[1] + 5])]));
  const est = (...types: number[]) => (x: number, y: number) => !dedans(x, y) || types.includes(carte.sols[idx(x, y)]);
  const mouille = est(SOL.eau, SOL.ponton), chemin = est(SOL.chemin, SOL.place, SOL.ponton);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++) {
      const s = carte.sols[idx(x, y)];
      if (s === SOL.eau || s === SOL.ponton) {
        const rive = EAUX.find((e) => x >= e.x && y >= e.y && x < e.x + e.w && y < e.y + e.h)?.rive ?? "sable";
        tuile(g, rives[rive], ...raccord(x, y, mouille), x, y);
      }
      if (s === SOL.chemin) peindreChemin(g, chemins, raccord(x, y, chemin), x, y);
    }
  for (let y = PONTON.y; y < PONTON.y + PONTON.h; y++)
    for (let x = PONTON.x; x < PONTON.x + PONTON.w; x++) if (dedans(x, y)) tuile(g, water, x - PONTON.x, y === PONTON.y + PONTON.h - 1 ? 14 : 13, x, y);
}

/** La clairière secrète : une herbe claire en rond, dorée au centre, que l'herbe sombre de la forêt n'a pas. */
function peindreClairiere(g: Dessin, floor: Source) {
  const { x, y, w, h } = SECRETS[0].dedans;
  const cx = (x + w / 2) * TUILE, cy = (y + h / 2) * TUILE;
  for (let j = y - 1; j < y + h + 1; j++)
    for (let i = x - 1; i < x + w + 1; i++)
      if (Math.hypot((i + 0.5 - x - w / 2) / (w / 2 + 1), (j + 0.5 - y - h / 2) / (h / 2 + 1)) < 0.9 + grain(i, j) * 0.15)
        tuile(g, floor, ...(grain(i, j) < 0.35 ? SOLS.village.decor[(i + j) % SOLS.village.decor.length] : SOLS.village.uni), i, j);
  const halo = g.createRadialGradient(cx, cy, 4, cx, cy, (w / 2) * TUILE);
  halo.addColorStop(0, "rgba(255,240,150,0.55)");
  halo.addColorStop(1, "rgba(255,240,150,0)");
  g.fillStyle = halo;
  g.fillRect(cx - w * TUILE, cy - w * TUILE, 2 * w * TUILE, 2 * w * TUILE);
}

/** La place du village, le sol des salles secrètes et le sable de l'île. */
function peindrePaves(g: Dessin, floor: Source, pave: Source) {
  const bord = (v: number, debut: number, n: number) => (v === debut ? 0 : v === debut + n - 1 ? 2 : 1);
  for (let y = PLACE.y; y < PLACE.y + PLACE.h; y++)
    for (let x = PLACE.x; x < PLACE.x + PLACE.w; x++) tuile(g, pave, 11 + bord(x, PLACE.x, PLACE.w), bord(y, PLACE.y, PLACE.h), x, y);
  // un pavage de briques claires, des massifs aux coins et le médaillon au centre
  for (let y = PLACE.y + 1; y < PLACE.y + PLACE.h - 1; y++) for (let x = PLACE.x + 1; x < PLACE.x + PLACE.w - 1; x++) tuile(g, pave, 1, 1, x, y);
  g.drawImage(pave, 15 * TUILE, 0, 4 * TUILE, 4 * TUILE, 46.5 * TUILE, 36 * TUILE, 4 * TUILE, 4 * TUILE);
  for (const [s, c, r] of [[SECRETS[1], 12, 13], [SECRETS[2], 1, 13]] as const)
    for (const p of plan(s)) if (p.sol) tuile(g, pave, c, r, p.x, p.y);
  peindreClairiere(g, floor);
  for (let y = ILE.y; y < ILE.y + ILE.h; y++) for (let x = ILE.x; x < ILE.x + ILE.w; x++) tuile(g, floor, ...SOLS.port.uni, x, y);
}

/** Falaises : un plateau vu de dessus, et sa paroi sur la dernière rangée. */
function peindreFalaises(g: Dessin, carte: Carte, relief: Source) {
  const f = (x: number, y: number) => !dedans(x, y) || carte.falaises[idx(x, y)] === 1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < L; x++) {
      if (!carte.falaises[idx(x, y)]) continue;
      const dansMine = x >= 8 && x < 21 && y < 12;
      const r0 = dansMine || zoneDe(x, y) === "montagne" ? 0 : 5;
      const o = f(x - 1, y), e = f(x + 1, y);
      const col = !o && !e ? 0 : !o ? 1 : !e ? 3 : 2;
      if (!f(x, y + 1)) {
        tuile(g, relief, col === 0 ? 8 : 3 + col, r0 + 2, x, y);
        g.fillStyle = "rgba(30,20,40,0.28)";
        g.fillRect(x * TUILE, (y + 1) * TUILE, TUILE, 4);
      } else tuile(g, relief, col, r0 + (!f(x, y - 1) ? 0 : !f(x, y + 2) ? 2 : 1), x, y);
    }
}

export function peindreSol(textures: Phaser.Textures.TextureManager, carte: Carte): HTMLCanvasElement {
  const img = (cle: string) => textures.get(cle).getSourceImage() as Source;
  const g = toile(L * TUILE, H * TUILE);
  const floor = img("floor");
  peindreHerbe(g, floor);
  peindrePaves(g, floor, img("interieur"));
  peindreEauEtChemins(g, carte, floor, img("water"));
  peindreFalaises(g, carte, img("relief"));

  // Les ombres des grandes choses, puis ce qui est à plat sur le sol.
  g.fillStyle = "rgba(25,30,20,0.25)";
  for (const o of carte.objets) {
    const m = MODELES[o.nom];
    if (!("solide" in m) || !m.solide) continue;
    const [sx, sy, sw, sh] = m.solide;
    const x = (o.x + sx + sw / 2) * TUILE + o.dx, y = (o.y + sy + sh) * TUILE + o.dy - 2;
    g.beginPath();
    g.ellipse(x, y, Math.max(sw * TUILE, (m.w * TUILE) / 2) * 0.58, m.w > 2 ? 7 : 4, 0, 0, 7);
    g.fill();
  }
  for (const o of carte.objets) {
    const m = MODELES[o.nom];
    if (("solide" in m && m.solide) || m.h > 1) continue;
    g.drawImage(img(m.planche), m.c * TUILE, m.r * TUILE, m.w * TUILE, m.h * TUILE, o.x * TUILE + o.dx, o.y * TUILE + o.dy, m.w * TUILE, m.h * TUILE);
  }
  return g.canvas;
}
