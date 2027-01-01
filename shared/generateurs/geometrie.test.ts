import { describe, expect, it } from "vitest";
import { AXES, checkGQ, makeGQ, THEMES, type GQ } from "./geometrie";

const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

describe("géométrie", () => {
  const qs = ([1, 2, 3] as const).flatMap((d) => makeGQ(600, THEMES.map((t) => t.id), seeded(3 + d), d));
  it("la réponse est toujours dans les choix et acceptée", () => {
    for (const q of qs) {
      if (q.choix) expect(q.choix).toContain(q.reponse);
      expect(checkGQ(q, q.reponse)).toBe(true);
    }
  });
  it("angles : la mesure annoncée correspond à la réponse", () => {
    for (const q of qs) {
      const m = q.enonce?.match(/angle mesure (\d+)°/);
      if (m) expect(q.reponse).toBe(+m[1] < 90 ? "aigu" : +m[1] === 90 ? "droit" : "obtus");
      const h = q.enonce?.match(/Il est (\d+) h pile/);
      if (h) { const deg = Math.min(+h[1], 12 - +h[1]) * 30; expect(q.reponse).toBe(deg < 90 ? "aigu" : deg === 90 ? "droit" : "obtus"); }
    }
  });
  it("symétrie : valeurs connues", () => expect(Object.fromEntries(AXES)["un carré"]).toBe(4));
  it("conversions : résultat recalculé depuis la consigne", () => {
    const U = [["km", "hm", "dam", "m", "dm", "cm", "mm"], ["kg", "hg", "dag", "g"], ["hL", "daL", "L", "dL", "cL", "mL"]];
    for (const q of qs.filter((x) => x.theme === "conversions")) {
      const m = q.consigne.match(/: ([\d ,]+) (\w+) = \? (\w+)/)!;
      const us = U.find((u) => u.includes(m[2]) && u.includes(m[3]))!;
      const exp = +m[1].replace(/ /g, "").replace(",", ".") * 10 ** (us.indexOf(m[3]) - us.indexOf(m[2]));
      expect(+q.reponse.replace(/ /g, "").replace(",", "."), q.consigne).toBeCloseTo(exp, 6);
    }
  });
  it("unités tolérées", () => {
    const q: GQ = { theme: "conversions", consigne: "", reponse: "2,5", aide: "", cours: "" };
    expect(checkGQ(q, "2,5 km")).toBe(true);
  });
});
