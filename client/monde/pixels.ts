/** Petits dessins faits ici, pixel par pixel : enseignes des matières et objets propres aux salles. */
import type { Domaine } from "../../shared/professeurs";

const TEINTES: Record<string, string> = {
  k: "#1a1423", w: "#fdf6e3", r: "#c8313e", b: "#2d64c8", j: "#ffc531", v: "#3f9e4a", m: "#8a5a34", o: "#e8792b", g: "#9aa0ad", c: "#8fd8ee", n: "#4d2f18",
};

/** Une icône de 12 x 12 par matière, lisible à la taille d'une enseigne. */
const ICONES: Record<Domaine, string[]> = {
  // un sablier : le temps des verbes
  conjugaison: [".kkkkkkkkkk.", "..kwwwwwwk..", "..kjjjjjjk..", "...kjjjjk...", "....kjjk....", ".....kk.....", ".....kk.....", "....kwjk....", "...kwwjwk...", "..kwwjjwwk..", "..kjjjjjjk..", ".kkkkkkkkkk."],
  // des blocs : la phrase qu'on construit
  grammaire: ["....kkkk....", "....krrk....", "....krrk....", "....kkkk....", "..kkkkkkkk..", "..kbbkkjjk..", "..kbbkkjjk..", "..kkkkkkkk..", "kkkkkkkkkkkk", "kvvkkookkbbk", "kvvkkookkbbk", "kkkkkkkkkkkk"],
  // une plume
  orthographe: [".........kk.", ".......kkbbk", "......kbbcbk", ".....kbbcbbk", "....kbbcbbk.", "...kbbcbbk..", "...kbcbbk...", "..kbcbkk....", "..kcbk......", "..kck.......", ".kk.........", "kk.........."],
  // plus et fois
  calcul: ["....kk......", "...kbbk.....", ".kkkbbkkk...", ".kbbbbbbk...", ".kkkbbkkk...", "...kbbk.....", "....kk......", "......kk..kk", "......krkkrk", ".......krrk.", "......krkkrk", "......kk..kk"],
  // une pizza moins une part
  fractions: ["....kkkk....", "..kkjjjjk...", ".kjjrjjjk...", ".kjjjjjjk...", "kjrjjjrjkkkk", "kjjjjjjjjjjk", "kjjjjjjrjjjk", "kjrjjjjjjjjk", ".kjjjrjjjjk.", ".kjjjjjjrjk.", "..kkjjjjkk..", "....kkkk...."],
  // une équerre
  geometrie: ["k...........", "kk..........", "kvk.........", "kvvk........", "kvwvk.......", "kvkwvk......", "kvk.kvk.....", "kvwk.kvk....", "kvkkkkkvk...", "kvwvwvwvvk..", "kvvvvvvvvvk.", "kkkkkkkkkkkk"],
  // un temple
  histoire: [".....kk.....", "...kkwwkk...", ".kkwwwwwwkk.", "kkkkkkkkkkkk", ".kwk.kk.kwk.", ".kwk.kk.kwk.", ".kwk.kk.kwk.", ".kwk.kk.kwk.", ".kwk.kk.kwk.", ".kkk.kk.kkk.", "kwwwwwwwwwwk", "kkkkkkkkkkkk"],
  // le drapeau du Royaume-Uni
  anglais: ["kkkkkkkkkkkk", "krwbbrrbbwrk", "kwrwbrrbwrwk", "kbwrwrrwrwbk", "kwwwwrrwwwwk", "krrrrrrrrrrk", "krrrrrrrrrrk", "kwwwwrrwwwwk", "kbwrwrrwrwbk", "kwrwbrrbwrwk", "krwbbrrbbwrk", "kkkkkkkkkkkk"],
};

export function toile(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

export function pixels(g: CanvasRenderingContext2D, lignes: string[], x: number, y: number, k = 1) {
  lignes.forEach((l, j) => [...l].forEach((p, i) => {
    if (p === ".") return;
    g.fillStyle = TEINTES[p];
    g.fillRect(x + i * k, y + j * k, k, k);
  }));
}

/** Le tapis au milieu de la salle, brodé de l'icône de la matière. */
export function tapis(domaine: Domaine, teinte: string): HTMLCanvasElement {
  const [c, g] = toile(48, 48);
  g.fillStyle = "#f1dcae";
  for (let x = 2; x < 48; x += 4) g.fillRect(x, 0, 2, 48);
  for (const [t, m] of [["#1a1423", 2], ["#ffc531", 3], [teinte, 5], ["#ffc531", 8], ["#f1dcae", 9]] as const) {
    g.fillStyle = t;
    g.fillRect(m, m, 48 - 2 * m, 48 - 2 * m);
  }
  pixels(g, ICONES[domaine], 12, 12, 2);
  return c;
}

/** La planche de bois portant l'icône de la matière. */
export function enseigne(domaine: Domaine): HTMLCanvasElement {
  const [c, g] = toile(16, 16);
  g.fillStyle = TEINTES.n;
  g.fillRect(0, 0, 16, 16);
  g.fillStyle = "#f1dcae";
  g.fillRect(1, 1, 14, 14);
  pixels(g, ICONES[domaine], 2, 2);
  return c;
}

/** Ce qui traîne sur les tables : couleur, x, y, largeur, hauteur. */
const DESSUS: Record<Domaine, [string, number, number, number, number][]> = {
  conjugaison: [["w", 8, 11, 12, 8], ["j", 28, 8, 6, 10], ["b", 38, 13, 5, 5]],
  orthographe: [["w", 7, 11, 11, 8], ["w", 22, 12, 10, 7], ["k", 36, 12, 5, 6], ["b", 38, 5, 2, 7]],
  calcul: [["w", 7, 11, 14, 8], ["r", 26, 11, 5, 5], ["b", 33, 11, 5, 5], ["v", 29, 5, 5, 5]],
  geometrie: [["c", 7, 10, 24, 9], ["w", 11, 13, 16, 1], ["j", 35, 11, 3, 8], ["v", 40, 15, 4, 3]],
  grammaire: [["r", 7, 12, 10, 6], ["b", 9, 7, 8, 5], ["w", 23, 11, 16, 8]],
  fractions: [["w", 6, 10, 16, 10], ["j", 8, 11, 12, 8], ["r", 11, 13, 3, 3], ["w", 28, 11, 9, 8], ["r", 30, 13, 5, 4], ["m", 40, 8, 4, 10]],
  histoire: [["w", 9, 11, 18, 8], ["m", 7, 10, 3, 10], ["m", 26, 10, 3, 10], ["j", 35, 10, 7, 9]],
  anglais: [["w", 8, 9, 20, 11], ["c", 10, 11, 16, 7], ["v", 14, 13, 6, 3], ["r", 32, 12, 4, 4], ["j", 39, 9, 4, 9]],
};

export type Objet = "horloge" | "lunette" | "globe" | "boulier" | "hublot" | "barre" | "tableau" | "table";

/** Objets qu'aucune planche ne fournit. Le tableau noir reçoit l'icône de la matière. */
export function objet(nom: Objet, domaine: Domaine): HTMLCanvasElement {
  const tailles: Record<Objet, [number, number]> = { horloge: [16, 32], lunette: [32, 32], globe: [16, 24], boulier: [32, 24], hublot: [16, 16], barre: [24, 24], tableau: [48, 28], table: [48, 32] };
  const [c, g] = toile(...tailles[nom]);
  const rect = (t: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = TEINTES[t];
    g.fillRect(x, y, w, h);
  };
  const rond = (t: string, x: number, y: number, r: number) => {
    for (let j = -r; j <= r; j++) {
      const l = Math.floor(Math.sqrt(r * r - j * j + r * 0.8));
      rect(t, x - l, y + j, 2 * l + 1, 1);
    }
  };
  if (nom === "horloge") {
    rect("k", 2, 0, 12, 32);
    rect("m", 3, 1, 10, 30);
    rond("k", 8, 8, 5);
    rond("w", 8, 8, 4);
    rect("k", 8, 5, 1, 4);
    rect("k", 8, 8, 3, 1);
    rect("k", 5, 17, 6, 11);
    rect("j", 7, 17, 1, 6);
    rond("j", 7, 24, 2);
  } else if (nom === "lunette") {
    for (let i = 0; i < 22; i++) {
      rect("k", 4 + i, 18 - Math.round(i * 0.7), 2, 7);
      rect(i > 17 ? "j" : "b", 4 + i, 19 - Math.round(i * 0.7), 2, 5);
    }
    rect("k", 12, 18, 3, 14);
    for (let i = 0; i < 8; i++) for (const x of [11 - i, 14 + i]) rect("k", x, 22 + i, 2, 3);
  } else if (nom === "globe") {
    rond("k", 8, 8, 7);
    rond("b", 8, 8, 6);
    rect("v", 5, 4, 4, 5);
    rect("v", 8, 8, 4, 4);
    rect("v", 10, 3, 2, 2);
    rect("k", 7, 16, 3, 5);
    rect("k", 3, 21, 11, 3);
    rect("j", 4, 22, 9, 1);
  } else if (nom === "boulier") {
    rect("n", 0, 0, 32, 24);
    rect("w", 2, 2, 28, 20);
    ["r", "b", "v", "o"].forEach((t, j) => {
      rect("g", 2, 5 + j * 5, 28, 1);
      for (let i = 0; i < 6; i++) rect(t, 3 + i * 4 + (i > j + 1 ? 5 : 0), 3 + j * 5, 3, 4);
    });
  } else if (nom === "hublot") {
    rond("k", 8, 8, 7);
    rond("j", 8, 8, 6);
    rond("c", 8, 8, 4);
    rect("b", 4, 9, 9, 3);
    rect("w", 6, 5, 2, 2);
  } else if (nom === "barre") {
    rond("k", 12, 12, 9);
    rond("o", 12, 12, 8);
    rond("k", 12, 12, 6);
    rond("n", 12, 12, 5);
    rect("o", 11, 0, 3, 24);
    rect("o", 0, 11, 24, 3);
    for (let i = 4; i < 21; i++) for (const y of [i, 23 - i]) rect("o", i, y, 2, 2);
    rond("j", 12, 12, 3);
  } else if (nom === "table") {
    rect("k", 1, 8, 46, 17);
    rect("o", 2, 9, 44, 12);
    rect("m", 2, 21, 44, 3);
    for (const x of [4, 40]) {
      rect("k", x, 25, 5, 7);
      rect("m", x + 1, 25, 3, 6);
    }
    DESSUS[domaine].forEach(([t, x, y, w, h]) => {
      rect("k", x - 1, y - 1, w + 2, h + 2);
      rect(t, x, y, w, h);
    });
  } else {
    rect("n", 0, 0, 48, 28);
    g.fillStyle = "#23433a";
    g.fillRect(2, 2, 44, 23);
    pixels(g, ICONES[domaine], 5, 7);
    for (const [x, y, w] of [[21, 6, 20], [21, 11, 15], [21, 16, 22], [21, 20, 11]]) rect("w", x, y, w, 1);
    rect("w", 30, 26, 5, 1);
  }
  return c;
}

/** Quatre images d'une ride qui s'élargit sur l'eau. */
export function onde(): HTMLCanvasElement {
  const [c, g] = toile(64, 16);
  [[6, 7, 4], [4, 8, 8], [3, 9, 10], [2, 10, 4]].forEach(([x, y, w], i) => {
    g.fillStyle = `rgba(255,255,255,${i === 3 ? 0.35 : 0.75})`;
    g.fillRect(i * 16 + x, y, w, 1);
    if (i === 1 || i === 2) g.fillRect(i * 16 + x + 3, y - 3, w - 4, 1);
  });
  return c;
}

/** La fontaine de la place, 48 x 40, quatre images : la vasque, le jet et les gouttes. */
export function fontaine(): HTMLCanvasElement {
  const [c, g] = toile(192, 40);
  for (let i = 0; i < 4; i++) {
    const rect = (t: string, x: number, y: number, w: number, h: number) => {
      g.fillStyle = t;
      g.fillRect(i * 48 + x, y, w, h);
    };
    const ovale = (t: string, cy: number, rx: number, ry: number) => {
      for (let y = -ry; y <= ry; y++) {
        const l = Math.round(rx * Math.sqrt(1 - (y * y) / (ry * ry + 1)));
        rect(t, 24 - l, cy + y, 2 * l, 1);
      }
    };
    ovale("rgba(25,30,20,0.25)", 32, 24, 8);
    ovale("#1a1423", 29, 23, 11);
    ovale("#8d93a6", 29, 22, 10);
    ovale("#d7dae4", 26, 22, 9);
    ovale("#1a1423", 26, 19, 7);
    ovale("#5cc8e8", 26, 18, 6);
    rect("#1a1423", 20, 12, 8, 16);
    rect("#b9bdcc", 21, 13, 6, 14);
    rect("#1a1423", 16, 11, 16, 5);
    rect("#d7dae4", 17, 12, 14, 3);
    rect("#8fd8ee", 23, 2 + (i % 2), 2, 10 - (i % 2));
    rect("#ffffff", 22, 1 + (i % 2), 4, 2);
    for (const s of [-1, 1])
      for (let k = 0; k < 4; k++) {
        const t = (k + i / 4) / 4;
        rect("#dff6ff", 24 + s * Math.round(3 + t * 12) - 1, Math.round(4 + 20 * t * t), 2, 2);
      }
    rect("#ffffff", 9 + i, 27, 4, 1);
    rect("#ffffff", 34 - i, 29, 4, 1);
  }
  return c;
}
