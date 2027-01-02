import { describe, expect, it } from "vitest";
import type { GameState } from "../../shared/contract";
import { DOMAINES } from "../../shared/professeurs";
import { QUETES } from "../../shared/quetes";
import { aReussirDabord, basculerMatiere, choixNiveaux, cocheMatiere, cristaux, invitation, issueExamen, niveauAuDessus, resumeCristaux, statutPersonnage } from "./logique";

const quete = (id: string) => QUETES.find((q) => q.id === id)!;
const etat = (statuts: Record<string, GameState["quetes"][number]["statut"]> = {}, plus: Partial<GameState> = {}) =>
  ({ quetes: QUETES.map((q) => ({ id: q.id, statut: statuts[q.id] ?? "disponible", sansFaute: false, gains: [] })), cristaux: [], ...plus }) as unknown as GameState;
const gains = [{ niveau: 1 as const, max: 12, maitrise: true }, { niveau: 2 as const, max: 300, maitrise: false }, { niveau: 3 as const, max: 600, maitrise: false }];

describe("choix du niveau", () => {
  const e = { id: "village-bienvenue", statut: "reussie" as const, sansFaute: false, niveau: 1 as const, gains };
  it("compare les gains et marque ce qui est déjà réussi", () => {
    expect(choixNiveaux(quete("village-bienvenue"), e)).toEqual([
      { niveau: 1, max: 12, reussi: true, maitrise: true, part: 0.02 }, { niveau: 2, max: 300, reussi: false, maitrise: false, part: 0.5 }, { niveau: 3, max: 600, reussi: false, maitrise: false, part: 1 },
    ]);
  });
  it("invite au niveau juste au-dessus, tant qu'il n'est pas réussi", () => {
    expect(niveauAuDessus(quete("village-bienvenue"), e, 1)?.niveau).toBe(2);
    expect(niveauAuDessus(quete("village-bienvenue"), { ...e, niveau: 3 }, 1)).toBeUndefined();
    expect(niveauAuDessus(quete("village-bienvenue"), e, 3)).toBeUndefined();
  });
  it("propose plus difficile, puis une autre quête quand tout est maîtrisé", () => {
    const q = quete("village-bienvenue");
    const avec = (...maitrises: boolean[]) => ({ ...e, gains: gains.map((g, i) => ({ ...g, maitrise: maitrises[i] })) });
    expect(invitation(q, avec(false, false, false))).toContain("Tu veux rejouer");
    expect(invitation(q, avec(true, false, false))).toContain("un niveau plus difficile");
    expect(invitation(q, avec(true, true, true))).toContain("D'autres quêtes");
  });
  it("ne propose que les niveaux de la quête", () => {
    expect(choixNiveaux(quete("village-final"), undefined).map((c) => c.niveau)).toEqual([3]);
  });
});

describe("programme", () => {
  it("coche, décoche et montre un état partiel", () => {
    const sans = basculerMatiere("maths", false, [...DOMAINES]);
    expect(sans).toEqual(["conjugaison", "grammaire", "orthographe", "histoire", "anglais"]);
    expect(cocheMatiere("maths", sans)).toBe("rien");
    expect(cocheMatiere("francais", ["grammaire"])).toBe("partie");
    expect(basculerMatiere("maths", true, sans)).toEqual([...DOMAINES]);
  });
});

describe("carte et dialogues", () => {
  it("un personnage hors programme n'a ni échec ni réussite à montrer", () => {
    expect(statutPersonnage(["hors_programme"])).toBe("hors_programme");
    expect(statutPersonnage(["hors_programme", "reussie"])).toBe("reussie");
    expect(statutPersonnage([])).toBeUndefined();
  });
  it("ne compte pas le cristal d'une région hors programme, sauf s'il est gagné", () => {
    expect(resumeCristaux(cristaux(etat({ "ruines-gardien": "hors_programme" }, { cristaux: ["port"] })))).toBe("1 cristal sur 3 (1 hors programme)");
    expect(cristaux(etat({ "ruines-gardien": "hors_programme" }, { cristaux: ["ruines"] }))[2].etat).toBe("gagne");
  });
  it("un gardien dit combien de quêtes actives il attend encore", () => {
    const coupe = { "foret-herbier": "hors_programme", "foret-pont": "hors_programme", "foret-echos": "hors_programme", "foret-affiches": "hors_programme", "foret-souvenirs": "hors_programme", "foret-accords": "hors_programme", "foret-bibliotheque": "reussie" } as const;
    expect(aReussirDabord(quete("foret-gardien"), etat(coupe))).toBe("Réussis encore 1 quête de cette région.");
  });
  it("ne réclame jamais une quête hors programme", () => {
    expect(aReussirDabord(quete("village-final"), etat({ "ruines-gardien": "hors_programme" }))).not.toContain("siècles");
  });
});

it("l'issue d'un examen", () => {
  expect(issueExamen({ reussie: true, badge: "calcul" }, false)).toBe("badge");
  expect(issueExamen({ reussie: true }, true)).toBe("deja");
  expect(issueExamen({ reussie: true }, false)).toBe("sans_badge");
  expect(issueExamen({ reussie: false }, false)).toBe("echec");
});
