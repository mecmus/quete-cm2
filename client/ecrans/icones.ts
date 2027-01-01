/** Les images des badges et des outils, dessinées pixel par pixel comme les enseignes des maisons. */
import type { Domaine, Outil } from "../../shared/professeurs";
import { h } from "../dom";
import { enseigne, pixels, toile } from "../monde/pixels";

const OUTILS: Record<Outil, string[]> = {
  hache: ["......kk....", ".....kggk...", "....kggggk..", "...kggggmk..", "...kgggmmk..", "....kkmmk...", ".....mmk....", "....mmk.....", "...mmk......", "..mmk.......", ".mmk........", "kkk........."],
  pioche: ["...kkkkkk...", ".kkggggggkk.", "kggkkmmkkggk", "kk...mm...kk", ".....mm.....", ".....mm.....", ".....mm.....", ".....mm.....", ".....mm.....", ".....mm.....", ".....mm.....", ".....kk....."],
  marteau: [".kkkkkkkkkk.", ".kggggggggk.", ".kggggggggk.", ".kggggggggk.", ".kkkkmmkkkk.", ".....mm.....", ".....mm.....", ".....mm.....", ".....mm.....", ".....mm.....", ".....mm.....", ".....kk....."],
  rame: ["..........kk", ".........kmk", "........kmk.", ".......kmk..", "......kmk...", ".....kmk....", "..kkkmk.....", ".koookk.....", "koooook.....", "koooook.....", "kooook......", ".kkkk......."],
  epee: ["..........kk", ".........kwk", "........kwck", ".......kwck.", "......kwck..", ".....kwck...", "..k.kwck....", "..kkwck.....", "...kjk......", "..kmkkk.....", ".kmk..k.....", "kjk........."],
  arc: ["..kk........", "..kmmk......", "..k..mmk....", "..k....mk...", "..k.....mk..", "..kwwwwwwmk.", "..k......mk.", "..k.....mk..", "..k....mk...", "..k..mmk....", "..kmmk......", "..kk........"],
  amulette: ["..j......j..", "..j......j..", "...j....j...", "....j..j....", ".....jj.....", "...kk..kk...", "..krrkkrrk..", "..krrrrrrk..", "...krrrrk...", "....krrk....", ".....kk.....", "............"],
  bottes: ["............", "..kkk.......", "..kmk..kkk..", "..kmk..kmk..", "..kmk..kmk..", "..kmk..kmk..", "..kmmk.kmmk.", "..kmmmkkmmmk", "..kjjjkkjjjk", "..kkkkkkkkkk", "............", "............"],
};

const images = new Map<string, string>();
function image(cle: string, dessiner: () => HTMLCanvasElement, classe: string) {
  if (!images.has(cle)) images.set(cle, dessiner().toDataURL());
  return h("img", { class: classe, src: images.get(cle), alt: "", width: 48, height: 48 });
}

export const imageBadge = (d: Domaine) => h("span", { class: "medaillon", "aria-hidden": "true" }, image(`badge-${d}`, () => enseigne(d), "pixel"));

export const imageOutil = (o: Outil) => image(`outil-${o}`, () => {
  const [c, g] = toile(12, 12);
  pixels(g, OUTILS[o], 0, 0);
  return c;
}, "pixel outil");
