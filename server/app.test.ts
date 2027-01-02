/** Tests de l'API par app.inject, sur une base temporaire et une horloge réglable. */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ARTICLES, TENUES_DE_DEPART, TENUES_EXCLUSIVES } from "../shared/boutique";
import type { AnswerResult, Challenge, FicheLecon, GameState, ParentOverview, Session, ShopItem } from "../shared/contract";
import { DOMAINES } from "../shared/professeurs";
import { formatsQuete, QUETES, QUETES_SOURCES } from "../shared/quetes";
import { creerServeur } from "./app";
import { MIGRATIONS } from "./db";
import { serie, type Epreuve } from "./epreuves";
import { hacher } from "./securite";

const CODE = "code-de-test";
const MINUTE = 60_000, JOUR = 24 * 60 * MINUTE;
type App = Awaited<ReturnType<typeof creerServeur>>;
type Methode = "GET" | "POST" | "PUT" | "DELETE";

let dossier: string, app: App, db: DatabaseSync, maintenant: number;
const demarrer = (options: Parameters<typeof creerServeur>[0] = {}) =>
  creerServeur({ dataDir: dossier, clientDir: join(dossier, "client"), signupCode: CODE, maintenant: () => maintenant, ...options });

beforeEach(async () => {
  dossier = mkdtempSync(join(tmpdir(), "quete-"));
  maintenant = Date.parse("2026-03-11T10:00:00Z"); // un mercredi
  app = await demarrer();
  db = new DatabaseSync(join(dossier, "quete.db"));
});
afterEach(async () => {
  db.close();
  await app.close();
  rmSync(dossier, { recursive: true, force: true });
});

/** Un navigateur : il garde son cookie et envoie X-Requested-With. */
function navigateur(ip = "10.0.0.1") {
  let cookie = "";
  return async <T = { error: string }>(method: Methode, url: string, corps?: unknown) => {
    const res = await app.inject({
      method, url,
      headers: { "x-requested-with": "quete", "x-forwarded-for": ip, ...(cookie && { cookie }), ...(corps !== undefined && { "content-type": "application/json" }) },
      ...(corps !== undefined && { payload: JSON.stringify(corps) }),
    });
    const pose = res.cookies.find((c) => c.name === "quete_session");
    if (pose) cookie = pose.value ? `quete_session=${pose.value}` : "";
    return { code: res.statusCode, corps: (res.body ? res.json() : undefined) as T, res };
  };
}
type Client = ReturnType<typeof navigateur>;

const inscription = (login: string) => ({ signupCode: CODE, login, password: "motdepasse", pin: "1234" });

async function famille(login = "dupont", ip = "10.0.0.1") {
  const c = navigateur(ip);
  expect((await c("POST", "/api/family", inscription(login))).code).toBe(200);
  expect((await c("POST", "/api/parent/unlock", { pin: "1234" })).code).toBe(200);
  const { corps } = await c<Session>("POST", "/api/children", { pseudo: "Zoé", skin: "Boy" });
  const id = corps.enfants[0].id;
  return { c, id, url: `/api/children/${id}` };
}

const lireEpreuve = (cid: string) => db.prepare("SELECT * FROM epreuves WHERE id = ?").get(cid) as Epreuve;
/** La bonne réponse de la question en cours, que seul le serveur connaît. */
function bonne(cid: string) {
  const e = lireEpreuve(cid);
  return serie(e)[(JSON.parse(e.file) as number[])[e.position]].reponse;
}
const FAUSSE = "réponse fausse";

async function commencer(c: Client, url: string, demande: object) {
  const r = await c<Challenge>("POST", `${url}/challenges`, demande);
  expect(r.code).toBe(200);
  return r.corps;
}
const repondre = (c: Client, url: string, cid: string, index: number, answer: unknown) =>
  c<AnswerResult>("POST", `${url}/challenges/${cid}/answer`, { index, answer });

/** Joue jusqu'au bout ; `rater` désigne les positions auxquelles on se trompe. */
async function jouer(c: Client, url: string, demande: object, rater: number[] = []) {
  const epreuve = await commencer(c, url, demande);
  for (let index = 0; ; index++) {
    const r = await repondre(c, url, epreuve.id, index, rater.includes(index) ? FAUSSE : bonne(epreuve.id));
    expect(r.code).toBe(200);
    expect(r.corps.correct).toBe(!rater.includes(index));
    if (r.corps.fin) return { ...r.corps.fin, reponses: index + 1, epreuve };
  }
}

const etat = async (c: Client, url: string) => (await c<GameState>("GET", `${url}/state`)).corps;
const solde = (enfantId: string) => (db.prepare("SELECT COALESCE(SUM(montant), 0) AS s FROM mouvements WHERE enfant_id = ?").get(enfantId) as { s: number }).s;
/** Donne des points sans jouer, par le registre comme le fait le serveur. */
const crediter = (enfantId: string, montant: number) =>
  db.prepare("INSERT INTO mouvements (enfant_id, type, montant, reference, jour, cree_le) VALUES (?, 'gain', ?, ?, '2026-01-01', ?)").run(enfantId, montant, `test-${Math.random()}`, maintenant);

describe("comptes et sécurité", () => {
  it("la création est fermée sans SIGNUP_CODE", async () => {
    await app.close();
    app = await demarrer({ signupCode: "" });
    const c = navigateur();
    expect((await c("POST", "/api/family", inscription("dupont"))).code).toBe(403);
    expect((await c<Session>("GET", "/api/session")).corps).toEqual({ connecte: false, enfants: [], creationOuverte: false });
  });

  it("refuse un mauvais code d'inscription et un identifiant déjà pris", async () => {
    const c = navigateur();
    expect((await c("POST", "/api/family", { ...inscription("dupont"), signupCode: "faux" })).code).toBe(403);
    expect(db.prepare("SELECT COUNT(*) AS n FROM familles").get()).toEqual({ n: 0 });
    expect((await c("POST", "/api/family", inscription("Dupont"))).code).toBe(200);
    expect((await navigateur()("POST", "/api/family", inscription("dupont"))).code).toBe(409);
  });

  it("valide les entrées", async () => {
    const { c, url, id } = await famille();
    const invalides: [Methode, string, unknown][] = [
      ["POST", "/api/family", { ...inscription("martin"), login: "x y" }],
      ["POST", "/api/family", { ...inscription("martin"), password: "court" }],
      ["POST", "/api/family", { ...inscription("martin"), pin: "12a4" }],
      ["POST", "/api/login", { login: "dupont" }],
      ["POST", "/api/children", { pseudo: "", skin: "Boy" }],
      ["POST", "/api/children", { pseudo: "a".repeat(21), skin: "Boy" }],
      ["POST", "/api/children", { pseudo: "Léo", skin: "Knight" }],
      ["PUT", `${url}/position`, { x: -1, y: 0 }],
      ["PUT", `${url}/position`, { x: 0, y: 5000 }],
      ["PUT", `${url}/position`, { x: "1", y: 1 }],
      ["POST", `${url}/challenges`, { questId: "village-panier", training: "foret" }],
      ["POST", `${url}/challenges`, { training: "lune" }],
      ["POST", `${url}/challenges`, { examen: "chimie" }],
      ["POST", `${url}/challenges`, { examen: "calcul", questId: "village-panier" }],
      ["POST", `${url}/challenges`, { questId: "village-panier", niveau: 0 }],
      ["POST", `${url}/challenges`, { questId: "village-panier", niveau: 4 }],
      ["POST", `${url}/challenges`, { questId: "ruines-locomotive", niveau: 3 }],
      ["PUT", `/api/parent/children/${id}/domaines`, { domaines: ["chimie"] }],
      ["PUT", `/api/parent/children/${id}/domaines`, { domaines: ["calcul", "calcul"] }],
      ["POST", `${url}/challenges/x/answer`, { index: -1, answer: "a" }],
      ["POST", `${url}/equip`, {}],
      ["POST", "/api/parent/rewards", { nom: "Cinéma", prix: 0 }],
      ["POST", "/api/parent/rewards", { nom: "Cinéma", prix: 100_001 }],
      ["POST", "/api/parent/rewards", { nom: "Cinéma", prix: 1.5 }],
      ["PUT", "/api/parent/settings", { limiteEcranMinutes: -5 }],
    ];
    for (const [methode, chemin, corps] of invalides) {
      const r = await c(methode, chemin, corps);
      expect(r.code, `${chemin} ${JSON.stringify(corps)}`).toBe(400);
      expect(r.corps.error).toBeTruthy();
    }
    expect((await c("POST", "/api/login", { login: "a", password: "x".repeat(40_000) })).code).toBe(413);
  });

  it("exige X-Requested-With sur toute requête non GET", async () => {
    for (const [method, url] of [["POST", "/api/login"], ["POST", "/api/logout"], ["PUT", "/api/parent/settings"], ["DELETE", "/api/children/x"]] as const) {
      const res = await app.inject({ method, url });
      expect(res.statusCode, url).toBe(403);
    }
  });

  it("cookie protégé, jeton et secrets hachés, déconnexion", async () => {
    const c = navigateur();
    const { res } = await c("POST", "/api/family", inscription("dupont"));
    const cookie = res.cookies.find((x) => x.name === "quete_session")!;
    expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "Strict", maxAge: 180 * 86_400, path: "/" });
    expect(Buffer.from(cookie.value, "base64url")).toHaveLength(32);
    const stocke = JSON.stringify([db.prepare("SELECT * FROM sessions").all(), db.prepare("SELECT * FROM familles").all()]);
    for (const secret of [cookie.value, "motdepasse", '"1234"']) expect(stocke).not.toContain(secret);
    await c("POST", "/api/logout");
    expect((await c<Session>("GET", "/api/session")).corps.connecte).toBe(false);
    expect((await c<Session>("POST", "/api/login", { login: "DUPONT", password: "motdepasse" })).corps.connecte).toBe(true);
    expect((await c("POST", "/api/login", { login: "dupont", password: "mauvais" })).code).toBe(401);
    maintenant += 181 * JOUR;
    expect((await c<Session>("GET", "/api/session")).corps.connecte).toBe(false);
  });

  it("refuse les routes parent sans PIN ou avec un PIN expiré", async () => {
    const { c, id } = await famille();
    const routes: [Methode, string, unknown?][] = [
      ["POST", "/api/children", { pseudo: "Léo", skin: "Boy" }], ["DELETE", `/api/children/${id}`], ["GET", "/api/parent/overview"],
      ["POST", "/api/parent/vouchers/x", { decision: "valide" }], ["PUT", "/api/parent/settings", { limiteEcranMinutes: 60 }],
      ["POST", "/api/parent/rewards", { nom: "Cinéma", prix: 10 }], ["DELETE", "/api/parent/rewards/x"],
      ["PUT", `/api/parent/children/${id}/domaines`, { domaines: ["calcul"] }],
    ];
    const toutes = async (code: number) => {
      for (const [m, u, corps] of routes) expect((await c(m, u, corps)).code, `${m} ${u}`).toBe(code);
    };
    await c("POST", "/api/parent/lock", { pin: "1234" });
    await toutes(403);
    await c("POST", "/api/parent/unlock", { pin: "1234" });
    maintenant += 10 * MINUTE;
    await toutes(403);
    expect((await c<Session>("GET", "/api/session")).corps.parentJusqua).toBeUndefined();
    await c("POST", "/api/logout");
    await toutes(401);
  });

  it("isole deux familles sur chaque route (404)", async () => {
    const a = await famille("dupont"), b = await famille("martin", "10.0.0.2");
    crediter(a.id, 1000);
    const epreuve = await commencer(a.c, a.url, { questId: "village-bienvenue" });
    await a.c("POST", `${a.url}/buy`, { itemId: "ecran-15" });
    const vueA = (await a.c<ParentOverview>("POST", "/api/parent/rewards", { nom: "Cinéma", prix: 10 })).corps;
    const bon = vueA.bons[0].id, recompense = vueA.recompenses[0].id;

    const interdits: [Methode, string, unknown?][] = [
      ["GET", `${a.url}/state`], ["PUT", `${a.url}/position`, { x: 1, y: 1 }], ["POST", `${a.url}/challenges`, { training: "foret" }],
      ["POST", `${a.url}/challenges/${epreuve.id}/answer`, { index: 0, answer: "a" }], ["GET", `${a.url}/shop`],
      ["POST", `${a.url}/buy`, { itemId: "ecran-15" }], ["POST", `${a.url}/equip`, { skin: "Child" }], ["DELETE", a.url],
      // son propre enfant avec l'épreuve ou la récompense de l'autre
      ["POST", `${b.url}/challenges/${epreuve.id}/answer`, { index: 0, answer: "a" }], ["POST", `${b.url}/buy`, { itemId: recompense }],
      [`POST`, `/api/parent/vouchers/${bon}`, { decision: "refuse" }], ["DELETE", `/api/parent/rewards/${recompense}`],
      ["GET", `${a.url}/lecons/calcul`], ["PUT", `/api/parent/children/${a.id}/domaines`, { domaines: ["calcul"] }],
    ];
    for (const [m, u, corps] of interdits) expect((await b.c(m, u, corps)).code, `${m} ${u}`).toBe(404);

    const vueB = (await b.c<ParentOverview>("GET", "/api/parent/overview")).corps;
    expect([vueB.bons, vueB.recompenses, vueB.enfants.map((e) => e.enfant.id)]).toEqual([[], [], [b.id]]);
    expect((await b.c<Session>("GET", "/api/session")).corps.enfants.map((e) => e.id)).toEqual([b.id]);
    expect((await b.c<{ id: string }[]>("GET", `${b.url}/shop`)).corps.map((x) => x.id)).not.toContain(recompense);
    expect(solde(a.id)).toBe(700);
  });

  it("limite les essais de connexion, par identifiant et par IP", async () => {
    await famille();
    const essai = (ip: string, login: string, password = "mauvais") => navigateur(ip)("POST", "/api/login", { login, password });
    for (let i = 0; i < 10; i++) expect((await essai("1.1.1.1", "dupont")).code).toBe(401);
    expect((await essai("1.1.1.1", "autre")).code).toBe(429); // même IP
    expect((await essai("2.2.2.2", "dupont", "motdepasse")).code).toBe(429); // même identifiant
    maintenant += 15 * MINUTE;
    expect((await essai("1.1.1.1", "dupont", "motdepasse")).code).toBe(200);
    for (let i = 0; i < 12; i++) expect((await essai("3.3.3.3", "dupont", "motdepasse")).code).toBe(200); // les succès ne comptent pas
  });

  it("ne se laisse pas abuser par une IP inventée devant celle du relais", async () => {
    let dernier = 0;
    for (let i = 0; i < 11; i++) dernier = (await navigateur(`9.9.9.${i}, 4.4.4.4`)("POST", "/api/login", { login: `inconnu${i}`, password: "mauvais" })).code;
    expect(dernier).toBe(429);
  });

  it("limite les essais de PIN et de création", async () => {
    const { c } = await famille();
    for (let i = 0; i < 10; i++) expect((await c("POST", "/api/parent/unlock", { pin: "0000" })).code).toBe(403);
    expect((await c("POST", "/api/parent/unlock", { pin: "1234" })).code).toBe(429);
    const pirate = navigateur("8.8.8.8");
    for (let i = 0; i < 10; i++) expect((await pirate("POST", "/api/family", { ...inscription(`f${i}xx`), signupCode: "faux" })).code).toBe(403);
    expect((await pirate("POST", "/api/family", inscription("f11xx"))).code).toBe(429);
  });
});

describe("épreuves", () => {
  const CLES_PUBLIQUES = ["consigne", "enonce", "indices", "visuel", "difficulte", "format", "choix", "clavier", "unite", "den", "max", "mots", "items"];

  it("ne divulgue aucune réponse dans Challenge ni dans `suivante`", async () => {
    const { c, url } = await famille();
    for (const demande of [{ questId: "village-bienvenue" }, { training: "village" }, { training: "ruines" }, { examen: "histoire" }]) {
      const epreuve = await commencer(c, url, demande);
      const propres = "questId" in demande ? ["questId"] : "examen" in demande ? ["domaine"] : [];
      expect(Object.keys(epreuve).sort()).toEqual(["coeurs", "coeursMax", "id", "index", "mode", "niveau", "question", "total", "zone", ...propres].sort());
      const r = (await repondre(c, url, epreuve.id, 0, FAUSSE)).corps;
      for (const q of [epreuve.question, r.suivante!.question]) expect(CLES_PUBLIQUES).toEqual(expect.arrayContaining(Object.keys(q)));
    }
  });

  it("refuse une quête verrouillée ou inconnue", async () => {
    const { c, url } = await famille();
    expect((await c("POST", `${url}/challenges`, { questId: "village-final" })).code).toBe(403);
    expect((await c("POST", `${url}/challenges`, { questId: "foret-grimoire" })).code).toBe(403);
    expect((await c("POST", `${url}/challenges`, { questId: "nulle-part" })).code).toBe(404);
  });

  it("crédite un sans-faute une seule fois ; la double réponse donne 409", async () => {
    const { c, url, id } = await famille();
    const epreuve = await commencer(c, url, { questId: "village-bienvenue" });
    expect(epreuve).toMatchObject({ coeurs: 3, total: 4, index: 0 });
    const premiere = bonne(epreuve.id);
    expect((await repondre(c, url, epreuve.id, 0, premiere)).code).toBe(200);
    expect((await repondre(c, url, epreuve.id, 0, premiere)).code).toBe(409);
    expect((await repondre(c, url, epreuve.id, 3, premiere)).code).toBe(409);
    await repondre(c, url, epreuve.id, 1, bonne(epreuve.id));
    await repondre(c, url, epreuve.id, 2, bonne(epreuve.id));
    const derniere = bonne(epreuve.id);
    const fin = (await repondre(c, url, epreuve.id, 3, derniere)).corps.fin!;
    expect(fin).toMatchObject({ reussie: true, sansFaute: true, points: 20, bonus: 38, plafondAtteint: false });
    expect((await repondre(c, url, epreuve.id, 3, derniere)).code).toBe(409);
    expect((await repondre(c, url, epreuve.id, 4, derniere)).code).toBe(409);
    expect(fin.etat).toMatchObject({ points: 58, pointsCumules: 58 });
    expect(fin.etat.quetes.find((q) => q.id === "village-bienvenue")).toMatchObject({ statut: "reussie", sansFaute: true, niveau: 1 });
    expect(solde(id)).toBe(58);
  });

  it("repose une question ratée une seule fois, à moitié prix, avec la fiche", async () => {
    const { c, url } = await famille();
    const epreuve = await commencer(c, url, { questId: "village-bienvenue" });
    const r = (await repondre(c, url, epreuve.id, 0, FAUSSE)).corps;
    expect(r).toMatchObject({ correct: false, coeurs: 2, suivante: { index: 1, total: 5 } });
    expect(r.solution).toBeTruthy();
    expect(r.fiche?.regle).toBeTruthy();
    for (let i = 1; i < 4; i++) expect((await repondre(c, url, epreuve.id, i, bonne(epreuve.id))).corps.suivante!.total).toBe(5);
    const fin = (await repondre(c, url, epreuve.id, 4, bonne(epreuve.id))).corps.fin!;
    expect(fin).toMatchObject({ reussie: true, sansFaute: false, points: 17, bonus: 25 });

    // Ratée deux fois : elle ne revient pas une troisième.
    const bis = await jouer(c, url, { questId: "village-panier" }, [0, 4]);
    expect(bis).toMatchObject({ reponses: 5, reussie: true });
  });

  it("s'arrête à 0 coeur : échec, points réduits, pas de quête réussie", async () => {
    const { c, url, id } = await famille();
    const fin = await jouer(c, url, { questId: "village-bienvenue" }, [2, 3, 4]);
    expect(fin).toMatchObject({ reussie: false, sansFaute: false, points: 3, bonus: 0, reponses: 5 }); // 30 % de 10
    expect(fin.etat.quetes.find((q) => q.id === "village-bienvenue")!.statut).toBe("disponible");
    expect(solde(id)).toBe(3);
    // On recommence aussitôt, et la première réussite garde son bonus.
    expect((await jouer(c, url, { questId: "village-bienvenue" })).bonus).toBe(38);
  });

  it("expire après 2 h, et une nouvelle épreuve remplace l'ouverte", async () => {
    const { c, url } = await famille();
    const a = await commencer(c, url, { questId: "village-bienvenue" });
    const b = await commencer(c, url, { training: "port" });
    expect(b).toMatchObject({ total: 3, coeurs: 3, mode: "duel", zone: "port" });
    expect((await repondre(c, url, a.id, 0, "a")).code).toBe(404);
    maintenant += 120 * MINUTE;
    expect((await repondre(c, url, b.id, 0, "a")).code).toBe(410);
  });

  it("reprend après un redémarrage du serveur, avec la même série", async () => {
    const { c, url, id } = await famille();
    const epreuve = await commencer(c, url, { questId: "foret-bibliotheque" });
    const suivante = (await repondre(c, url, epreuve.id, 0, FAUSSE)).corps.suivante!;
    expect(suivante.total).toBe(7);
    const attendue = bonne(epreuve.id);
    await app.close();
    app = await demarrer();
    expect((await repondre(c, url, epreuve.id, 1, attendue)).corps.correct).toBe(true);
    for (let i = 2; i < 7; i++) expect((await repondre(c, url, epreuve.id, i, bonne(epreuve.id))).code).toBe(200);
    expect(solde(id)).toBe(5 * 5 + 2 + 25);
  });

  it("chaque quête se régénère à l'identique d'après ce qui est figé dans l'épreuve", () => {
    for (const q of QUETES) for (const niveau of q.niveaux) {
      const source = {
        sujets: JSON.stringify(QUETES_SOURCES[q.id].sujets), formats: JSON.stringify(formatsQuete(q.id, niveau)),
        niveau, nb: q.nbQuestions, graine: 123456,
      };
      const vue = () => serie(source).map((x) => [x.publique, x.reponse]);
      expect(vue(), q.id).toEqual(vue());
    }
  });

  it("plafonne les gains réduits à 75 points par jour de Paris", async () => {
    const { c, url, id } = await famille();
    await jouer(c, url, { questId: "village-bienvenue" });
    const rejeu = await jouer(c, url, { questId: "village-bienvenue" });
    expect(rejeu).toMatchObject({ points: 2, bonus: 0, plafondAtteint: false });
    expect(rejeu.etat.reductibleRestantAujourdhui).toBe(73);
    let fin = rejeu;
    for (let i = 0; i < 20 && !fin.plafondAtteint; i++) fin = await jouer(c, url, { training: "foret" });
    expect(fin.plafondAtteint).toBe(true);
    expect((await jouer(c, url, { questId: "village-bienvenue" })).points).toBe(0);
    expect(solde(id)).toBe(58 + 75);
    maintenant += JOUR;
    expect((await etat(c, url)).reductibleRestantAujourdhui).toBe(75);
    expect((await jouer(c, url, { training: "foret" })).points).toBe(11); // 30 % de 3 × 13
  });

  it("remet les quatre cristaux, puis ouvre et réussit le combat final", async () => {
    const { c, url, id } = await famille();
    const cristaux: string[] = [];
    const faites = new Set<string>();
    for (;;) {
      const ouvertes = (await etat(c, url)).quetes.filter((x) => x.statut === "disponible");
      if (!ouvertes.length) break;
      const q = QUETES.find((x) => x.id === ouvertes[0].id)!;
      const fin = await jouer(c, url, { questId: q.id });
      expect(fin.reussie, q.id).toBe(true);
      expect(fin.epreuve.coeurs).toBe(q.gardien ? 5 : 3);
      if (fin.cristal) cristaux.push(fin.cristal);
      faites.add(q.id);
    }
    // Sans outil, les quatre trésors restent fermés.
    expect(faites.size).toBe(QUETES.filter((q) => !q.tresor).length);
    expect(cristaux.sort()).toEqual(["foret", "montagne", "port", "ruines"]);
    const e = await etat(c, url);
    expect([...e.cristaux].sort()).toEqual(cristaux);
    expect(e.points).toBe(solde(id));
    expect((await jouer(c, url, { questId: "foret-gardien" })).cristal).toBeUndefined();

    await c("POST", "/api/parent/unlock", { pin: "1234" });
    const vue = (await c<ParentOverview>("GET", "/api/parent/overview")).corps.enfants[0];
    expect(vue.matieres.map((m) => m.matiere)).toEqual(["anglais", "francais", "histoire", "maths"]);
  }, 60_000);
});

/** Réussit l'examen d'un domaine, avec les erreurs voulues. */
const examen = (c: Client, url: string, domaine: string, rater: number[] = []) => jouer(c, url, { examen: domaine }, rater);
const regler = (c: Client, id: string, domaines: readonly string[]) => c<ParentOverview>("PUT", `/api/parent/children/${id}/domaines`, { domaines });
const statutsDe = async (c: Client, url: string) => Object.fromEntries((await etat(c, url)).quetes.map((q) => [q.id, q.statut]));
const reussir = (enfantId: string, ...quetes: string[]) => {
  for (const q of quetes) db.prepare("INSERT INTO reussites VALUES (?, ?, 0, 2)").run(enfantId, q);
};
const sans = (...coupes: string[]) => DOMAINES.filter((d) => !coupes.includes(d));

describe("niveaux au choix", () => {
  it("paie chaque niveau à son barème, sans jamais payer deux fois un bonus", async () => {
    const { c, url, id } = await famille();
    const jouerNiveau = (niveau: number, rater: number[] = []) => jouer(c, url, { questId: "village-bienvenue", niveau }, rater);
    const gains = async () => (await etat(c, url)).quetes.find((q) => q.id === "village-bienvenue")!.gains.map((g) => g.max);
    expect(await gains()).toEqual([58, 165, 420]);
    expect(await jouerNiveau(1)).toMatchObject({ points: 20, bonus: 38, niveau: 1 });
    expect(await gains()).toEqual([2, 127, 383]);
    expect(await jouerNiveau(2)).toMatchObject({ points: 52, bonus: 75, niveau: 2 }); // (75 − 25) × 1,5
    // Un échec à un niveau supérieur jamais réussi ne paie que 30 % et ne change pas le meilleur niveau.
    expect(await jouerNiveau(3, [0, 1, 2])).toMatchObject({ reussie: false, bonus: 0 });
    expect((await etat(c, url)).quetes.find((q) => q.id === "village-bienvenue")!.niveau).toBe(2);
    expect(await jouerNiveau(3)).toMatchObject({ points: 120, bonus: 188, niveau: 3 }); // (200 − 75) × 1,5 = 187,5
    expect(await jouerNiveau(3)).toMatchObject({ points: 12, bonus: 0 });
    expect(await jouerNiveau(1)).toMatchObject({ points: 2, bonus: 0 });
    expect((await etat(c, url)).points).toBe(solde(id));
  });

  it("première réussite directement en ★★★ : tout le bonus ; le niveau par défaut est le plus bas", async () => {
    const { c, url } = await famille();
    expect(await jouer(c, url, { questId: "village-bienvenue", niveau: 3 })).toMatchObject({ points: 120, bonus: 300 });
    expect((await commencer(c, url, { questId: "village-panier" })).niveau).toBe(1);
    expect((await commencer(c, url, { questId: "village-panier", niveau: 2 })).question.difficulte).toBe(2);
  });
});

describe("professeurs, outils et trésors", () => {
  it("sert 3 à 7 fiches de leçon par domaine", async () => {
    const { c, url } = await famille();
    for (const domaine of DOMAINES) {
      const r = await c<FicheLecon[]>("GET", `${url}/lecons/${domaine}`);
      expect(r.code, domaine).toBe(200);
      expect(r.corps.length, domaine).toBeGreaterThanOrEqual(3);
      expect(r.corps.length, domaine).toBeLessThanOrEqual(7);
      for (const f of r.corps) {
        expect(Object.keys(f).filter((k) => !["titre", "regle", "points", "exemples", "pieges", "astuce"].includes(k))).toEqual([]);
        expect(f.titre && f.regle && f.points.length).toBeTruthy();
      }
    }
    expect((await c("GET", `${url}/lecons/chimie`)).code).toBe(404);
  });

  it.each([
    // 3 questions ★ (5) puis 5 ★★ (13) ; une question reprise vaut la moitié de son propre niveau.
    [[], { points: 80, bonus: 113 }, "calcul"],
    [[0], { points: 77, bonus: 75 }, "calcul"],
    [[3], { points: 73, bonus: 75 }, "calcul"],
    [[0, 3], { points: 70, bonus: 75 }, undefined],
  ])("examen avec les erreurs %j : badge à une erreur au plus", async (rater, gain, badge) => {
    const { c, url, id } = await famille();
    const fin = await examen(c, url, "calcul", rater);
    expect(fin.epreuve).toMatchObject({ domaine: "calcul", niveau: 2, coeurs: 3, total: 8, mode: "duel" });
    expect(fin).toMatchObject({ reussie: true, ...gain });
    expect([fin.badge, fin.outil]).toEqual([badge, badge && "pioche"]);
    expect(fin.etat).toMatchObject({ badges: badge ? ["calcul"] : [], outils: badge ? ["pioche"] : [], points: solde(id) });
  });

  it("donne le badge et l'outil une seule fois, le bonus à la première réussite seulement", async () => {
    const { c, url, id } = await famille();
    expect(await examen(c, url, "anglais", [0, 1, 2])).toMatchObject({ reussie: false, bonus: 0 });
    expect(await examen(c, url, "anglais", [0, 1])).toMatchObject({ reussie: true, bonus: 75 });
    expect(await examen(c, url, "anglais")).toMatchObject({ badge: "anglais", outil: "rame", points: 24, bonus: 0 }); // 30 % : pas encore maîtrisé
    const encore = await examen(c, url, "anglais");
    expect(encore.points).toBe(8); // 10 % : le badge vaut maîtrise
    expect([encore.badge, encore.outil, encore.bonus]).toEqual([undefined, undefined, 0]);
    expect(encore.etat).toMatchObject({ badges: ["anglais"], outils: ["rame"], points: solde(id) });
    const vue = (await c<ParentOverview>("GET", "/api/parent/overview")).corps.enfants[0];
    expect(vue).toMatchObject({ badges: ["anglais"], domaines: [...DOMAINES] });
  });

  it("l'amulette ajoute un coeur aux quêtes et aux examens, pas à l'entraînement", async () => {
    const { c, url } = await famille();
    expect((await examen(c, url, "fractions")).outil).toBe("amulette");
    expect(await commencer(c, url, { questId: "village-bienvenue" })).toMatchObject({ coeurs: 4, coeursMax: 4 });
    expect(await commencer(c, url, { examen: "calcul" })).toMatchObject({ coeurs: 4, coeursMax: 4 });
    expect(await commencer(c, url, { training: "port" })).toMatchObject({ coeurs: 3, coeursMax: 3 });
  });

  it("refuse le trésor sans l'outil ; sa tenue se gagne mais ne s'achète pas", async () => {
    const { c, url, id } = await famille();
    const boutique = async () => (await c<ShopItem[]>("GET", `${url}/shop`)).corps.filter((a) => TENUES_EXCLUSIVES.some((t) => t.id === a.id));
    crediter(id, 5000);
    expect((await c("POST", `${url}/challenges`, { questId: "tresor-foret" })).code).toBe(403);
    expect((await c("POST", `${url}/buy`, { itemId: "skin-Master" })).code).toBe(404);
    expect((await c("POST", `${url}/equip`, { skin: "Master" })).code).toBe(403);
    expect((await c("POST", "/api/children", { pseudo: "Léo", skin: "Master" })).code).toBe(400);
    expect(await boutique()).toEqual([]);

    await examen(c, url, "conjugaison");
    const fin = await jouer(c, url, { questId: "tresor-foret" });
    expect(fin.epreuve).toMatchObject({ niveau: 3, total: 8 });
    expect(fin).toMatchObject({ reussie: true, points: 240, bonus: 300, tenue: "Master" });
    expect(fin.etat.skins).toContain("Master");
    expect(await boutique()).toEqual([expect.objectContaining({ id: "skin-Master", possede: true })]);
    expect((await c("POST", `${url}/buy`, { itemId: "skin-Master" })).code).toBe(404);
    expect((await c<GameState>("POST", `${url}/equip`, { skin: "Master" })).corps.enfant.skin).toBe("Master");
    expect((await jouer(c, url, { questId: "tresor-foret" })).tenue).toBeUndefined();
    expect((await etat(c, url)).points).toBe(solde(id));
  });
});

describe("composition de l'examen", () => {
  it("3 ★ puis 5 ★★, la même série après un redémarrage", async () => {
    const { c, url } = await famille();
    const epreuve = await commencer(c, url, { examen: "grammaire" });
    expect(epreuve).toMatchObject({ niveau: 2, total: 8 });
    const questions = serie(lireEpreuve(epreuve.id));
    expect(questions.map((q) => q.publique.difficulte)).toEqual([1, 1, 1, 2, 2, 2, 2, 2]);
    expect(epreuve.question).toEqual(questions[0].publique);
    await app.close();
    app = await demarrer();
    for (let index = 0; index < 8; index++) {
      const r = (await repondre(c, url, epreuve.id, index, bonne(epreuve.id))).corps;
      expect(r.correct).toBe(true);
      expect(r.suivante?.question).toEqual(questions[index + 1]?.publique);
    }
  });
});

describe("domaines choisis par le parent", () => {
  it("tout est actif par défaut, et le dernier domaine ne peut pas être coupé", async () => {
    const { c, url, id } = await famille();
    expect((await etat(c, url)).domaines).toEqual([...DOMAINES]);
    expect((await regler(c, id, [])).code).toBe(400);
    const r = await regler(c, id, ["anglais"]);
    expect([r.code, r.corps.enfants[0].domaines]).toEqual([200, ["anglais"]]);
    expect((await etat(c, url)).domaines).toEqual(["anglais"]);
    expect((await regler(c, id, DOMAINES)).corps.enfants[0].domaines).toEqual([...DOMAINES]);
  });

  it("ferme les quêtes, examens et entraînements coupés, jamais le village", async () => {
    const { c, url, id } = await famille();
    await regler(c, id, ["anglais"]);
    const s = await statutsDe(c, url);
    expect([s["foret-bibliotheque"], s["foret-gardien"], s["port-perroquet"]]).toEqual(["hors_programme", "hors_programme", "disponible"]);
    expect([s["village-bienvenue"], s["village-panier"]]).toEqual(["disponible", "disponible"]);
    for (const demande of [{ questId: "foret-bibliotheque" }, { questId: "foret-gardien" }, { examen: "calcul" }])
      expect((await c("POST", `${url}/challenges`, demande)).code, JSON.stringify(demande)).toBe(403);
    await jouer(c, url, { questId: "village-panier" });
    await jouer(c, url, { training: "montagne" });
    expect(db.prepare("SELECT DISTINCT matiere FROM reponses").all()).toEqual([{ matiere: "anglais" }]);
  });

  it("gardien et final s'adaptent au programme", async () => {
    const { c, url, id } = await famille();
    await regler(c, id, sans("conjugaison", "grammaire"));
    reussir(id, "foret-echos");
    expect((await statutsDe(c, url))["foret-gardien"]).toBe("verrouillee");
    reussir(id, "foret-affiches");
    expect((await statutsDe(c, url))["foret-gardien"]).toBe("disponible");

    reussir(id, "montagne-gardien", "ruines-gardien", "port-gardien");
    expect((await statutsDe(c, url))["village-final"]).toBe("verrouillee");
    await regler(c, id, sans("conjugaison", "grammaire", "orthographe"));
    expect((await statutsDe(c, url))["village-final"]).toBe("disponible");
    expect((await jouer(c, url, { questId: "village-final" })).reussie).toBe(true);
    expect(db.prepare("SELECT COUNT(*) AS n FROM reponses WHERE matiere = 'francais'").get()).toEqual({ n: 0 });
    expect((await etat(c, url)).cristaux).toHaveLength(3); // rien n'est effacé
  });

  it("ne casse pas une épreuve ouverte, même après un redémarrage", async () => {
    const { c, url, id } = await famille();
    const epreuve = await commencer(c, url, { questId: "foret-bibliotheque", niveau: 2 });
    await repondre(c, url, epreuve.id, 0, bonne(epreuve.id));
    await regler(c, id, ["anglais"]);
    await app.close();
    app = await demarrer();
    for (let index = 1; ; index++) {
      const r = await repondre(c, url, epreuve.id, index, bonne(epreuve.id));
      expect(r.corps.correct).toBe(true);
      if (r.corps.fin) break;
    }
    expect(solde(id)).toBe(6 * 13 + 113);
    await c("POST", "/api/parent/unlock", { pin: "1234" });
    await regler(c, id, DOMAINES);
    expect((await statutsDe(c, url))["foret-bibliotheque"]).toBe("reussie");
  });

  it("le réglage d'un enfant ne touche pas les autres", async () => {
    const a = await famille(), b = await famille("martin", "10.0.0.2");
    await regler(a.c, a.id, ["anglais"]);
    expect((await etat(b.c, b.url)).domaines).toEqual([...DOMAINES]);
    expect((await regler(b.c, a.id, DOMAINES)).code).toBe(404);
    expect((await etat(a.c, a.url)).domaines).toEqual(["anglais"]);
  });
});

describe("migration d'une base 0.1", () => {
  it("garde l'historique, donne leur niveau aux réussites et demande de recommencer l'épreuve ouverte", async () => {
    await app.close();
    db.close();
    rmSync(join(dossier, "quete.db"));
    for (const suffixe of ["-wal", "-shm"]) rmSync(join(dossier, `quete.db${suffixe}`), { force: true });

    const ancienne = new DatabaseSync(join(dossier, "quete.db"));
    ancienne.exec(`${MIGRATIONS[0]}; PRAGMA user_version = 1;`);
    const inserer = (sql: string, ...valeurs: (string | number | null)[]) => ancienne.prepare(sql).run(...valeurs);
    inserer("INSERT INTO familles VALUES ('f1', 'dupont', ?, ?, 120, ?)", await hacher("motdepasse"), await hacher("1234"), maintenant);
    inserer("INSERT INTO enfants VALUES ('e1', 'f1', 'Zoé', 'Boy', NULL, 10, 20, ?)", maintenant);
    for (const q of ["village-bienvenue", "foret-bibliotheque", "foret-grimoire"]) inserer("INSERT INTO reussites VALUES ('e1', ?, 1)", q);
    inserer("INSERT INTO reponses VALUES ('e1', 'francais', 'conjugaison/present', 0, ?)", maintenant);
    inserer("INSERT INTO mouvements (enfant_id, type, montant, reference, jour, cree_le) VALUES ('e1', 'gain', 900, 'a', '2026-03-01', ?)", maintenant);
    inserer("INSERT INTO mouvements (enfant_id, type, montant, reference, jour, cree_le) VALUES ('e1', 'achat', -200, 'b', '2026-03-02', ?)", maintenant);
    inserer("INSERT INTO possessions VALUES ('e1', 'skin-Villager')");
    inserer("INSERT INTO epreuves VALUES ('ep', 'e1', 'village-panier', 'village', 1, 'x', '[0]', 0, 3, 0, 0, 0, ?)", maintenant + MINUTE);
    ancienne.close();

    app = await demarrer();
    db = new DatabaseSync(join(dossier, "quete.db"));
    expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: 3 });
    const c = navigateur();
    expect((await c("POST", "/api/login", { login: "dupont", password: "motdepasse" })).code).toBe(200);
    const url = "/api/children/e1";
    const e = await etat(c, url);
    expect(e).toMatchObject({ points: 700, pointsCumules: 900, position: { x: 10, y: 20 }, domaines: [...DOMAINES], badges: [], outils: [] });
    expect(e.skins).toContain("Villager");
    expect(e.quetes.filter((q) => q.statut === "reussie").map((q) => [q.id, q.niveau, q.sansFaute])).toEqual([
      ["village-bienvenue", 1, true], ["foret-bibliotheque", 2, true], ["foret-grimoire", 3, true],
    ]);
    expect(db.prepare("SELECT quete_id, niveau, nombre, sans_faute FROM reussites_niveaux ORDER BY niveau").all()).toEqual([
      { quete_id: "village-bienvenue", niveau: 1, nombre: 1, sans_faute: 1 },
      { quete_id: "foret-bibliotheque", niveau: 2, nombre: 1, sans_faute: 1 },
      { quete_id: "foret-grimoire", niveau: 3, nombre: 1, sans_faute: 1 },
    ]);
    expect(db.prepare("SELECT COUNT(*) AS n FROM reponses").get()).toEqual({ n: 1 });
    expect((await repondre(c, url, "ep", 0, "a")).code).toBe(410);
    // Réussie sans faute en 0.1 : maîtrisée, donc 10 % ; la dépasser paie la différence.
    expect(await jouer(c, url, { questId: "foret-bibliotheque", niveau: 2 })).toMatchObject({ points: 7, bonus: 0 });
    expect(await jouer(c, url, { questId: "foret-bibliotheque", niveau: 3 })).toMatchObject({ points: 180, bonus: 188 });
    expect((await etat(c, url)).points).toBe(solde("e1"));
  });
});

describe("migration d'une base en version 2", () => {
  it("garde solde et réussites, et compte chacune une fois à son niveau", async () => {
    await app.close();
    db.close();
    for (const suffixe of ["", "-wal", "-shm"]) rmSync(join(dossier, `quete.db${suffixe}`), { force: true });

    const ancienne = new DatabaseSync(join(dossier, "quete.db"));
    ancienne.exec(`${MIGRATIONS[0]}; ${MIGRATIONS[1]}; PRAGMA user_version = 2;`);
    const inserer = (sql: string, ...valeurs: (string | number | null)[]) => ancienne.prepare(sql).run(...valeurs);
    inserer("INSERT INTO familles VALUES ('f1', 'dupont', ?, ?, 120, ?)", await hacher("motdepasse"), await hacher("1234"), maintenant);
    inserer("INSERT INTO enfants VALUES ('e1', 'f1', 'Zoé', 'Boy', NULL, NULL, NULL, ?)", maintenant);
    inserer("INSERT INTO reussites (enfant_id, quete_id, sans_faute, niveau) VALUES ('e1', 'village-bienvenue', 0, 2)");
    inserer("INSERT INTO reussites (enfant_id, quete_id, sans_faute, niveau) VALUES ('e1', 'village-panier', 1, 1)");
    inserer("INSERT INTO mouvements (enfant_id, type, montant, reference, jour, cree_le) VALUES ('e1', 'gain', 900, 'a', '2026-03-01', ?)", maintenant);
    inserer("INSERT INTO mouvements (enfant_id, type, montant, reference, jour, cree_le) VALUES ('e1', 'achat', -200, 'b', '2026-03-02', ?)", maintenant);
    ancienne.close();

    app = await demarrer();
    db = new DatabaseSync(join(dossier, "quete.db"));
    expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: 3 });
    expect(db.prepare("SELECT quete_id, niveau, nombre, sans_faute FROM reussites_niveaux ORDER BY niveau").all()).toEqual([
      { quete_id: "village-panier", niveau: 1, nombre: 1, sans_faute: 1 },
      { quete_id: "village-bienvenue", niveau: 2, nombre: 1, sans_faute: 0 },
    ]);
    const c = navigateur();
    expect((await c("POST", "/api/login", { login: "dupont", password: "motdepasse" })).code).toBe(200);
    const url = "/api/children/e1";
    const e = await etat(c, url);
    expect(e).toMatchObject({ points: 700, pointsCumules: 900 });
    const maitrises = (id: string) => e.quetes.find((q) => q.id === id)!.gains.map((g) => g.maitrise);
    expect(maitrises("village-bienvenue")).toEqual([true, false, false]);
    expect(maitrises("village-panier")[0]).toBe(true);
    // Deuxième réussite en ★★ : 30 % cette fois, maîtrisé ensuite.
    expect((await jouer(c, url, { questId: "village-bienvenue", niveau: 2 })).points).toBe(15);
    expect((await jouer(c, url, { questId: "village-bienvenue", niveau: 2 })).points).toBe(5);
    expect((await etat(c, url)).points).toBe(solde("e1"));
  });
});

describe("partie 0.2 reprise par la 0.3 (base en version 3)", () => {
  const ANCIENNES = ["foret-bibliotheque", "foret-herbier", "foret-pont", "foret-echos", "foret-gardien"];

  it("garde quêtes, maîtrise, badges et domaines coupés ; une épreuve périmée se recommence", async () => {
    await app.close();
    db.close();
    for (const suffixe of ["", "-wal", "-shm"]) rmSync(join(dossier, `quete.db${suffixe}`), { force: true });

    const ancienne = new DatabaseSync(join(dossier, "quete.db"));
    ancienne.exec(`${MIGRATIONS.slice(0, 3).join(";")}; PRAGMA user_version = 3;`);
    const inserer = (sql: string, ...valeurs: (string | number | null)[]) => ancienne.prepare(sql).run(...valeurs);
    inserer("INSERT INTO familles VALUES ('f1', 'dupont', ?, ?, 120, ?)", await hacher("motdepasse"), await hacher("1234"), maintenant);
    inserer("INSERT INTO enfants VALUES ('e1', 'f1', 'Zoé', 'Boy', NULL, NULL, NULL, ?)", maintenant);
    for (const q of ANCIENNES) {
      inserer("INSERT INTO reussites (enfant_id, quete_id, sans_faute, niveau) VALUES ('e1', ?, 1, 2)", q);
      inserer("INSERT INTO reussites_niveaux VALUES ('e1', ?, 2, 1, 1)", q);
    }
    inserer("INSERT INTO badges VALUES ('e1', 'conjugaison', ?)", maintenant);
    inserer("INSERT INTO domaines_coupes VALUES ('e1', 'histoire')");
    inserer("INSERT INTO mouvements (enfant_id, type, montant, reference, jour, cree_le) VALUES ('e1', 'gain', 900, 'a', '2026-03-01', ?)", maintenant);
    // ouverte avant la mise à jour, et dont la série ne se retrouve plus
    inserer(`INSERT INTO epreuves (id, enfant_id, quete_id, zone, graine, empreinte, file, position, coeurs, points, erreurs, finie, expire_le, niveau, sujets, formats, nb, coeurs_max)
      VALUES ('ep', 'e1', 'foret-bibliotheque', 'foret', 1, 'ancienne', '[0]', 0, 3, 0, 0, 0, ?, 2, '["conjugaison"]', '["saisie"]', 6, 3)`, maintenant + MINUTE);
    ancienne.close();

    app = await demarrer();
    db = new DatabaseSync(join(dossier, "quete.db"));
    expect(db.prepare("PRAGMA user_version").get()).toEqual({ user_version: 3 });
    const c = navigateur();
    expect((await c("POST", "/api/login", { login: "dupont", password: "motdepasse" })).code).toBe(200);
    const url = "/api/children/e1";
    const e = await etat(c, url);
    expect(e).toMatchObject({ points: 900, badges: ["conjugaison"], outils: ["hache"], domaines: DOMAINES.filter((d) => d !== "histoire") });
    const quete = (id: string) => e.quetes.find((q) => q.id === id)!;
    // le gardien déjà vaincu le reste, même si la région compte de nouvelles quêtes
    for (const id of ANCIENNES) expect(quete(id), id).toMatchObject({ statut: "reussie", niveau: 2, sansFaute: true });
    expect(quete("foret-bibliotheque").gains.map((g) => g.maitrise)).toEqual([true, true, false]);
    for (const id of ["foret-souvenirs", "foret-accords", "montagne-meteo", "montagne-troupeau", "montagne-forge"]) expect(quete(id).statut, id).toBe("disponible");
    expect(e.cristaux).toEqual(["foret"]);

    const perimee = await repondre(c, url, "ep", 0, "a");
    expect(perimee.code).toBe(410);
    expect(perimee.corps).toMatchObject({ error: expect.stringContaining("Recommence") });
    expect(await jouer(c, url, { questId: "foret-souvenirs", niveau: 2 })).toMatchObject({ reussie: true });
    expect(await jouer(c, url, { questId: "montagne-troupeau", niveau: 3 })).toMatchObject({ reussie: true });
    expect(await jouer(c, url, { questId: "foret-bibliotheque", niveau: 2 })).toMatchObject({ bonus: 0 });
  });
});

describe("maîtrise", () => {
  const ID = "village-bienvenue";
  const gainsDe = async (c: Client, url: string) => (await etat(c, url)).quetes.find((q) => q.id === ID)!.gains;
  const jouerNiveau = (c: Client, url: string, niveau: number, rater: number[] = []) => jouer(c, url, { questId: ID, niveau }, rater);
  const maitrises = async (c: Client, url: string) => (await gainsDe(c, url)).map((g) => g.maitrise);

  it("réussi avec une faute : 30 % ; après la deuxième réussite : 10 %", async () => {
    const { c, url, id } = await famille();
    await jouerNiveau(c, url, 1, [0]);
    expect(await maitrises(c, url)).toEqual([false, false, false]);
    expect(await jouerNiveau(c, url, 1, [0])).toMatchObject({ points: 5, bonus: 0 }); // 30 % de 17
    expect(await maitrises(c, url)).toEqual([true, false, false]);
    expect(await jouerNiveau(c, url, 1)).toMatchObject({ points: 2, bonus: 0 }); // 10 % de 20
    expect((await etat(c, url)).points).toBe(solde(id));
  });

  it("sans faute : 10 % aussitôt, même en cas d'échec", async () => {
    const { c, url, id } = await famille();
    await jouerNiveau(c, url, 1);
    expect(await maitrises(c, url)).toEqual([true, false, false]);
    expect(await jouerNiveau(c, url, 1)).toMatchObject({ points: 2, bonus: 0 });
    expect(await jouerNiveau(c, url, 1, [2, 3, 4])).toMatchObject({ reussie: false, points: 1, bonus: 0 }); // 10 % de 10
    expect((await etat(c, url)).points).toBe(solde(id));
  });

  it("un niveau inférieur est maîtrisé à 10 % ; monter reste à plein tarif", async () => {
    const { c, url, id } = await famille();
    await jouerNiveau(c, url, 2, [0]);
    expect(await maitrises(c, url)).toEqual([true, false, false]);
    expect(await jouerNiveau(c, url, 1)).toMatchObject({ points: 2, bonus: 0 });
    expect(await jouerNiveau(c, url, 3)).toMatchObject({ points: 120, bonus: 188 });
    expect(await maitrises(c, url)).toEqual([true, true, true]);
    expect((await etat(c, url)).points).toBe(solde(id));
  });

  it("le gain affiché est le gain crédité, plafond compris", async () => {
    const { c, url, id } = await famille();
    const verifier = async (niveau: number) => {
      const annonce = (await gainsDe(c, url)).find((g) => g.niveau === niveau)!.max;
      const avant = solde(id);
      const fin = await jouerNiveau(c, url, niveau);
      expect(fin.points + fin.bonus).toBe(annonce);
      expect(solde(id) - avant).toBe(annonce);
    };
    await jouerNiveau(c, url, 1, [0]);
    for (const niveau of [1, 1, 2, 2, 1, 3, 3]) await verifier(niveau);
    // Presque au plafond : le gain annoncé est rogné de la même façon.
    db.prepare("UPDATE mouvements SET reduit = 70 WHERE id = (SELECT MAX(id) FROM mouvements)").run();
    db.prepare("UPDATE mouvements SET reduit = 0 WHERE id < (SELECT MAX(id) FROM mouvements)").run();
    await verifier(3);
    await verifier(3);
    expect((await etat(c, url)).points).toBe(solde(id));
  });
});

describe("boutique et parents", () => {
  it("le catalogue a de quoi faire, avec des sprites qui existent", () => {
    const skins = ARTICLES.filter((a) => a.type === "skin"), compagnons = ARTICLES.filter((a) => a.type === "compagnon");
    expect(skins.length).toBeGreaterThanOrEqual(10);
    expect(compagnons.length).toBeGreaterThanOrEqual(6);
    expect(ARTICLES.filter((a) => a.type === "ecran").map((a) => a.minutes)).toEqual([15, 30, 60]);
    expect(TENUES_DE_DEPART).toHaveLength(3);
    expect(new Set(ARTICLES.map((a) => a.id)).size).toBe(ARTICLES.length);
    for (const [sprites, liste] of [["heros", [...skins, ...TENUES_EXCLUSIVES]], ["animaux", compagnons]] as const)
      for (const a of liste) expect(readdirSync(join("public/assets", sprites))).toContain(a.sprite);
    expect(TENUES_EXCLUSIVES.map((t) => t.sprite)).toEqual(QUETES.flatMap((q) => (q.tresor ? [q.tresor.tenue] : [])));
    for (const t of TENUES_EXCLUSIVES) expect(skins.map((a) => a.id)).not.toContain(t.id);
  });

  it("refuse un achat sans assez de points, puis achète et équipe", async () => {
    const { c, url, id } = await famille();
    expect((await c("POST", `${url}/buy`, { itemId: "compagnon-Cat" })).code).toBe(409);
    expect((await c("POST", `${url}/equip`, { compagnon: "Cat" })).code).toBe(403);
    expect((await c("POST", `${url}/equip`, { skin: "Knight" })).code).toBe(403);
    expect((await c("POST", `${url}/buy`, { itemId: "inconnu" })).code).toBe(404);
    crediter(id, 600);
    const achat = await c<GameState>("POST", `${url}/buy`, { itemId: "compagnon-Cat" });
    expect(achat.corps).toMatchObject({ points: 0, pointsCumules: 600, compagnons: ["Cat"] });
    expect((await c<GameState>("POST", `${url}/equip`, { compagnon: "Cat", skin: "Child" })).corps).toMatchObject({ compagnon: "Cat", enfant: { skin: "Child" } });
    expect((await c<GameState>("POST", `${url}/equip`, { compagnon: null })).corps.compagnon).toBeUndefined();
    await c("PUT", `${url}/position`, { x: 100, y: 200.5 });
    expect((await etat(c, url)).position).toEqual({ x: 100, y: 200.5 });
  });

  it("un double clic ne donne ni double tenue ni solde négatif", async () => {
    const { c, url, id } = await famille();
    crediter(id, 1000);
    const deux = (itemId: string) => Promise.all([c("POST", `${url}/buy`, { itemId }), c("POST", `${url}/buy`, { itemId })]);
    expect((await deux("skin-Villager")).map((r) => r.code).sort()).toEqual([200, 409]);
    expect(solde(id)).toBe(800);
    expect((await deux("ecran-30")).map((r) => r.code)).toEqual([200, 409]); // 250 points restants
    expect(solde(id)).toBe(250);
  });

  it("respecte la limite d'écran de la semaine", async () => {
    const { c, url, id } = await famille();
    crediter(id, 10_000);
    const acheter = async (itemId: string) => (await c("POST", `${url}/buy`, { itemId })).code;
    expect([await acheter("ecran-60"), await acheter("ecran-60"), await acheter("ecran-15")]).toEqual([200, 200, 409]);
    await c("PUT", "/api/parent/settings", { limiteEcranMinutes: 135 });
    expect(await acheter("ecran-15")).toBe(200);
    maintenant += 7 * JOUR;
    expect(await acheter("ecran-60")).toBe(200);
    // Des bons refusés plus récents ne font pas sortir un bon validé du compte de la semaine.
    db.prepare("UPDATE bons SET statut = 'valide' WHERE cree_le = ?").run(maintenant);
    const inserer = db.prepare("INSERT INTO bons VALUES (?, ?, 'x', 15, 1, 'refuse', ?, ?)");
    for (let i = 0; i < 60; i++) inserer.run(`refus-${i}`, id, maintenant + 1, maintenant + 1);
    maintenant += MINUTE;
    await c("POST", "/api/parent/unlock", { pin: "1234" });
    expect((await c<ParentOverview>("GET", "/api/parent/overview")).corps.enfants[0].minutesCetteSemaine).toBe(60);
  });

  it("fige le prix dans le bon et ne rembourse un refus qu'une fois", async () => {
    const { c, url, id } = await famille();
    crediter(id, 500);
    const { corps: vue } = await c<ParentOverview>("POST", "/api/parent/rewards", { nom: "Cinéma", prix: 400 });
    const recompense = vue.recompenses[0].id;
    await c("POST", `${url}/buy`, { itemId: recompense });
    await c("DELETE", `/api/parent/rewards/${recompense}`);
    const bon = (await etat(c, url)).bons[0];
    expect(bon).toMatchObject({ nom: "Cinéma", prix: 400, statut: "en_attente", pseudo: "Zoé", enfantId: id });
    const decider = (decision: string) => c<ParentOverview>("POST", `/api/parent/vouchers/${bon.id}`, { decision });
    const refus = await decider("refuse");
    expect(refus.corps.bons[0]).toMatchObject({ statut: "refuse", decideLe: maintenant });
    expect([(await decider("refuse")).code, (await decider("valide")).code]).toEqual([409, 409]);
    const e = await etat(c, url);
    expect([e.points, e.pointsCumules, solde(id)]).toEqual([500, 500, 500]);
    expect(db.prepare("SELECT type, montant FROM mouvements WHERE type <> 'gain' ORDER BY id").all()).toEqual([{ type: "achat", montant: -400 }, { type: "remboursement", montant: 400 }]);
  });

  it("donne au parent les statistiques et les notions à revoir", async () => {
    const { c, url } = await famille();
    await jouer(c, url, { questId: "village-bienvenue" }, [0]);
    const vue = (await c<ParentOverview>("GET", "/api/parent/overview")).corps;
    expect(vue.limiteEcranMinutes).toBe(120);
    const [e] = vue.enfants;
    expect(e).toMatchObject({ points: e.pointsCumules, minutesCetteSemaine: 0 });
    expect(e.matieres.reduce((s, m) => s + m.reponses, 0)).toBe(5);
    expect(e.matieres.reduce((s, m) => s + m.justes, 0)).toBe(4);
    expect(e.notionsARevoir).toEqual([{ cours: expect.any(String), titre: expect.any(String), erreurs: 1 }]);
  });

  it("supprime un enfant avec tout son historique", async () => {
    const { c, url, id } = await famille();
    await jouer(c, url, { questId: "village-bienvenue" });
    expect((await c<Session>("DELETE", url)).corps.enfants).toEqual([]);
    for (const table of ["mouvements", "epreuves", "reponses", "reussites", "reussites_niveaux"])
      expect(db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE enfant_id = ?`).get(id)).toEqual({ n: 0 });
  });
});

describe("service", () => {
  it("/healthz interroge la base et les en-têtes sont posés", async () => {
    const res = await app.inject("/healthz");
    expect(res.statusCode).toBe(200);
    expect(res.headers).toMatchObject({ "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" });
    expect(res.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(res.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  });

  it("cache long pour les fichiers à empreinte, no-cache pour le reste", async () => {
    const client = join(dossier, "client");
    mkdirSync(join(client, "assets", "heros"), { recursive: true });
    for (const f of ["index.html", "assets/index-Ab3_x-9Q.js", "assets/heros/SpriteSheet.png"]) writeFileSync(join(client, f), "x");
    await app.close();
    app = await demarrer();
    const cache = async (url: string) => (await app.inject(url)).headers["cache-control"];
    expect(await cache("/")).toBe("no-cache");
    expect(await cache("/index.html")).toBe("no-cache");
    expect(await cache("/assets/index-Ab3_x-9Q.js")).toBe("public, max-age=31536000, immutable");
    expect(await cache("/assets/heros/SpriteSheet.png")).toBe("no-cache");
    expect((await app.inject("/absent")).json()).toEqual({ error: "Page introuvable." });
  });

  it("sauvegarde la base à chaud et garde les 14 dernières", async () => {
    await famille();
    const sauvegardes = join(dossier, "sauvegardes");
    mkdirSync(sauvegardes);
    for (let j = 10; j < 25; j++) writeFileSync(join(sauvegardes, `quete-2020-01-${j}T00-00-00-000Z.db`), "");
    execFileSync(process.execPath, ["scripts/sauvegarde.mjs"], { env: { ...process.env, DATA_DIR: dossier }, stdio: "pipe" });
    const fichiers = readdirSync(sauvegardes).sort();
    expect(fichiers).toHaveLength(14);
    expect(fichiers[0]).toContain("2020-01-12");
    const copie = new DatabaseSync(join(sauvegardes, fichiers.at(-1)!));
    expect(copie.prepare("SELECT identifiant FROM familles").get()).toEqual({ identifiant: "dupont" });
    copie.close();
  });
});
