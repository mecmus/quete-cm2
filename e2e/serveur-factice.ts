/**
 * Faux serveur en mémoire, conforme à shared/contract.ts, pour jouer et tester le client.
 * Il n'est jamais importé par le client : ses réponses restent ici.
 *
 *   npm run factice            (compile le client en mode « e2e » puis sert sur le port 3920)
 */
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import fastifyCookie from "@fastify/cookie";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { ARTICLES, TENUES_DE_DEPART } from "../shared/boutique";
import type { AnswerResult, Child, Difficulte, Equipement, GameState, Matiere, ParentOverview, Position, Session, ShopItem, Voucher, Zone } from "../shared/contract";
import { fiche, genererSerie, type Question, type Sujet } from "../shared/moteur";
import { coeurs, gainEpreuve, gainMaximum, LIMITE_ECRAN_DEFAUT, minutesCetteSemaine, pointsReponse } from "../shared/points";
import { DOMAINES } from "../shared/professeurs";
import { formatsQuete, QUETES, QUETES_SOURCES } from "../shared/quetes";
import { statuts } from "../shared/regles";
import { COMPTE } from "./compte";

type Joueur = { enfant: Child; points: number; cumules: number; reduit: number; reussies: Map<string, { sansFaute: boolean; niveau: Difficulte }>; skins: Set<string>; compagnons: Set<string>; compagnon?: string; position?: Position; stats: Map<Matiere, [number, number]>; erreurs: Map<string, number> };
type Famille = { login: string; password: string; pin: string; enfants: Map<string, Joueur>; bons: Voucher[]; recompenses: { id: string; nom: string; prix: number }[]; limite: number };
type Epreuve = { id: string; joueur: string; questId?: string; zone: Zone; difficulte: Difficulte; file: { q: Question; reprise: boolean }[]; index: number; total: number; coeurs: number; gagnes: number; sansFaute: boolean };
type Seance = { famille: Famille; parentJusqua: number };

const SUJETS_ZONE: Record<Zone, Sujet[]> = {
  village: ["mental"], foret: ["conjugaison", "homophones", "natures"], montagne: ["mental", "operations"], ruines: ["histoire-t1", "histoire-t4"], port: ["be", "have", "can"],
};

export async function creerServeurFactice({ clientDir = resolve("dist/e2e"), points = 1000 } = {}) {
  const app = Fastify({ bodyLimit: 32 * 1024 });
  await app.register(fastifyCookie);

  const familles = new Map<string, Famille>();
  const seances = new Map<string, Seance>();
  const epreuves = new Map<string, Epreuve>();

  const nouveauJoueur = (pseudo: string, skin: string, solde = 0): Joueur => ({
    enfant: { id: randomUUID(), pseudo, skin }, points: solde, cumules: solde, reduit: 0, reussies: new Map(), skins: new Set([...TENUES_DE_DEPART, skin]), compagnons: new Set(), stats: new Map(), erreurs: new Map(),
  });
  /** La prochaine réponse sera refusée avec un 410 (accès de test). */
  let perimee = false;
  function remettre() {
    perimee = false;
    familles.clear();
    seances.clear();
    epreuves.clear();
    const lea = nouveauJoueur("Léa", "Boy", points);
    familles.set(COMPTE.login, { login: COMPTE.login, password: COMPTE.password, pin: COMPTE.pin, enfants: new Map([[lea.enfant.id, lea]]), bons: [], recompenses: [{ id: randomUUID(), nom: "Choisir le dessert", prix: 120 }], limite: LIMITE_ECRAN_DEFAUT });
  }
  remettre();

  const erreur = (rep: FastifyReply, statut: number, message: string) => rep.code(statut).send({ error: message });
  const seanceDe = (req: FastifyRequest) => seances.get(req.cookies.quete_session ?? "");
  const session = (s?: Seance): Session => ({
    connecte: !!s, login: s?.famille.login, parentJusqua: s && s.parentJusqua > Date.now() ? s.parentJusqua : undefined,
    enfants: s ? [...s.famille.enfants.values()].map((j) => j.enfant) : [], creationOuverte: true,
  });
  const ouvrir = (rep: FastifyReply, famille: Famille) => {
    const jeton = randomUUID(), s = { famille, parentJusqua: 0 };
    seances.set(jeton, s);
    rep.setCookie("quete_session", jeton, { path: "/", httpOnly: true, sameSite: "strict" });
    return session(s);
  };

  // Le faux serveur ne connaît ni les domaines coupés ni les outils : tout est au programme, les trésors restent fermés.
  const statut = (j: Joueur, id: string) => statuts(j.reussies, [...DOMAINES], []).get(id)!;
  const etat = (f: Famille, j: Joueur): GameState => ({
    enfant: j.enfant, points: j.points, pointsCumules: j.cumules, reductibleRestantAujourdhui: 150 - j.reduit,
    quetes: QUETES.map((q) => {
      const fait = j.reussies.get(q.id);
      return {
        id: q.id, statut: statut(j, q.id), sansFaute: fait?.sansFaute ?? false, niveau: fait?.niveau,
        gains: q.niveaux.map((niveau) => ({ niveau, max: gainMaximum(q.nbQuestions, niveau, fait?.niveau, j.reduit) })),
      };
    }),
    badges: [], outils: [], domaines: [...DOMAINES],
    cristaux: QUETES.filter((q) => q.gardien && q.zone !== "village" && j.reussies.has(q.id)).map((q) => q.zone),
    skins: [...j.skins], compagnons: [...j.compagnons], compagnon: j.compagnon, position: j.position,
    bons: f.bons.filter((b) => b.enfantId === j.enfant.id),
  });
  const vueParent = (f: Famille): ParentOverview => ({
    limiteEcranMinutes: f.limite, bons: f.bons, recompenses: f.recompenses,
    enfants: [...f.enfants.values()].map((j) => ({
      enfant: j.enfant, points: j.points, pointsCumules: j.cumules, domaines: [...DOMAINES], badges: [],      minutesCetteSemaine: minutesCetteSemaine(f.bons.filter((b) => b.enfantId === j.enfant.id), Date.now()),
      matieres: [...j.stats].map(([matiere, [reponses, justes]]) => ({ matiere, reponses, justes })),
      notionsARevoir: [...j.erreurs].map(([cours, erreurs]) => ({ cours, titre: fiche(cours)?.titre ?? cours, erreurs })),
    })),
  });

  app.addHook("onRequest", async (req, rep) => {
    // Mêmes en-têtes que le vrai serveur : le client doit fonctionner sous cette politique.
    rep.header("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'");
    if (req.url.startsWith("/api/") && req.method !== "GET" && req.headers["x-requested-with"] !== "quete") return erreur(rep, 403, "Demande refusée.");
  });

  app.get("/api/session", async (req) => session(seanceDe(req)));
  app.post("/api/login", async (req, rep) => {
    const c = req.body as { login: string; password: string };
    const f = familles.get(c.login);
    if (!f || f.password !== c.password) return erreur(rep, 401, "Identifiant ou mot de passe incorrect.");
    return ouvrir(rep, f);
  });
  app.post("/api/family", async (req, rep) => {
    const c = req.body as typeof COMPTE;
    if (c.signupCode !== COMPTE.signupCode) return erreur(rep, 403, "Le code d'inscription n'est pas le bon.");
    if (familles.has(c.login)) return erreur(rep, 409, "Cet identifiant est déjà pris.");
    const f: Famille = { login: c.login, password: c.password, pin: c.pin, enfants: new Map(), bons: [], recompenses: [], limite: LIMITE_ECRAN_DEFAUT };
    familles.set(f.login, f);
    return ouvrir(rep, f);
  });
  app.post("/api/logout", async (req, rep) => {
    seances.delete(req.cookies.quete_session ?? "");
    rep.clearCookie("quete_session", { path: "/" });
    return session();
  });

  type Ctx = { s: Seance; f: Famille; j: Joueur; p: Record<string, string>; corps: Record<string, unknown> };
  type Methode = "GET" | "POST" | "PUT" | "DELETE";
  function route(method: Methode, url: string, parent: boolean, faire: (c: Ctx, rep: FastifyReply) => unknown) {
    app.route({
      method, url,
      handler: async (req, rep) => {
        const s = seanceDe(req);
        if (!s) return erreur(rep, 401, "Connecte-toi pour continuer.");
        if (parent && s.parentJusqua < Date.now()) return erreur(rep, 403, "Demande à un parent de saisir son code.");
        const p = req.params as Record<string, string>;
        const j = p.enfant ? s.famille.enfants.get(p.enfant) : undefined;
        if (p.enfant && !j) return erreur(rep, 404, "Ce héros n'existe pas.");
        return faire({ s, f: s.famille, j: j!, p, corps: (req.body ?? {}) as Record<string, unknown> }, rep);
      },
    });
  }

  route("POST", "/api/parent/unlock", false, ({ s, f, corps }, rep) => {
    if (corps.pin !== f.pin) return erreur(rep, 403, "Ce code parent n'est pas le bon.");
    s.parentJusqua = Date.now() + 10 * 60_000;
    return session(s);
  });
  route("POST", "/api/parent/lock", false, ({ s }) => {
    s.parentJusqua = 0;
    return session(s);
  });
  route("POST", "/api/children", true, ({ s, f, corps }, rep) => {
    if (!TENUES_DE_DEPART.includes(String(corps.skin))) return erreur(rep, 400, "Cette tenue n'est pas encore à toi.");
    const j = nouveauJoueur(String(corps.pseudo), String(corps.skin));
    f.enfants.set(j.enfant.id, j);
    return session(s);
  });
  route("DELETE", "/api/children/:enfant", true, ({ s, f, j }) => {
    f.enfants.delete(j.enfant.id);
    f.bons = f.bons.filter((b) => b.enfantId !== j.enfant.id);
    return session(s);
  });
  route("GET", "/api/children/:enfant/state", false, ({ f, j }) => etat(f, j));
  route("PUT", "/api/children/:enfant/position", false, ({ j, corps }, rep) => {
    j.position = corps as Position;
    return rep.code(204).send();
  });

  route("POST", "/api/children/:enfant/challenges", false, ({ j, corps }, rep) => {
    const quete = QUETES.find((q) => q.id === corps.questId);
    const zone = quete?.zone ?? (corps.training as Zone);
    if (!quete && !SUJETS_ZONE[zone]) return erreur(rep, 404, "Cette quête n'existe pas.");
    if (quete && statut(j, quete.id) === "verrouillee") return erreur(rep, 403, "Cette quête est encore fermée.");
    const difficulte = (corps.niveau as Difficulte | undefined) ?? quete?.niveaux[0] ?? 1;
    const questions = genererSerie(quete
      ? { sujets: QUETES_SOURCES[quete.id].sujets, formats: formatsQuete(quete.id, difficulte), difficulte, n: quete.nbQuestions }
      : { sujets: SUJETS_ZONE[zone], formats: ["choix", "saisie"], difficulte, n: 3 });
    for (const [id, e] of epreuves) if (e.joueur === j.enfant.id) epreuves.delete(id);
    const e: Epreuve = { id: randomUUID(), joueur: j.enfant.id, questId: quete?.id, zone, difficulte, file: questions.map((q) => ({ q, reprise: false })), index: 0, total: questions.length, coeurs: coeurs(quete?.gardien === true), gagnes: 0, sansFaute: true };
    epreuves.set(e.id, e);
    return { id: e.id, mode: quete?.mode ?? "duel", zone, questId: quete?.id, niveau: difficulte, coeurs: e.coeurs, coeursMax: e.coeurs, total: e.total, index: 0, question: questions[0].publique };
  });

  route("POST", "/api/children/:enfant/challenges/:cid/answer", false, ({ f, j, p, corps }, rep) => {
    const e = epreuves.get(p.cid);
    if (!e || e.joueur !== j.enfant.id) return erreur(rep, 404, "Cette épreuve n'existe plus.");
    if (corps.index !== e.index) return erreur(rep, 409, "Tu as déjà répondu à cette question.");
    if (perimee) {
      perimee = false;
      return erreur(rep, 410, "Cette épreuve a duré trop longtemps. Recommence-la !");
    }
    const { q, reprise } = e.file[e.index];
    const correct = q.corriger(corps.answer as string);
    const quete = QUETES.find((x) => x.id === e.questId);
    const matiere: Matiere = quete && quete.matiere !== "toutes" ? quete.matiere : ({ foret: "francais", montagne: "maths", ruines: "histoire", port: "anglais", village: "maths" } as const)[e.zone];
    const stat = j.stats.get(matiere) ?? [0, 0];
    j.stats.set(matiere, [stat[0] + 1, stat[1] + Number(correct)]);
    if (correct) e.gagnes += pointsReponse(e.difficulte, reprise);
    else {
      e.coeurs--;
      e.sansFaute = false;
      if (q.cours) j.erreurs.set(q.cours, (j.erreurs.get(q.cours) ?? 0) + 1);
      if (!reprise) e.file.push({ q, reprise: true });
    }
    e.index++;
    const resultat: AnswerResult = { correct, solution: q.solution, explication: q.explication, fiche: correct ? undefined : fiche(q.cours ?? ""), coeurs: e.coeurs };
    if (e.coeurs > 0 && e.index < e.file.length) resultat.suivante = { index: e.index, total: e.file.length, question: e.file[e.index].q.publique };
    else {
      epreuves.delete(e.id);
      const reussie = e.coeurs > 0;
      const meilleur = quete && j.reussies.get(quete.id)?.niveau;
      const record = reussie && !!quete && (!meilleur || e.difficulte > meilleur);
      const premiere = record && !meilleur;
      const g = gainEpreuve({ pointsReponses: e.gagnes, niveau: e.difficulte, record, meilleur, sansFaute: e.sansFaute, dejaReduitAujourdhui: j.reduit });
      j.points += g.points + g.bonus;
      j.cumules += g.points + g.bonus;
      j.reduit += g.reduit;
      if (reussie && quete) j.reussies.set(quete.id, { sansFaute: e.sansFaute || (j.reussies.get(quete.id)?.sansFaute ?? false), niveau: record ? e.difficulte : meilleur! });
      resultat.fin = { reussie, points: g.points, bonus: g.bonus, sansFaute: e.sansFaute, niveau: e.difficulte, cristal: premiere && quete?.gardien && quete.zone !== "village" ? quete.zone : undefined, plafondAtteint: g.plafondAtteint, etat: etat(f, j) };
    }
    return resultat;
  });

  const boutique = (f: Famille, j: Joueur): ShopItem[] => [
    ...ARTICLES.map((a) => ({ ...a, possede: (a.type === "skin" && j.skins.has(a.sprite!)) || (a.type === "compagnon" && j.compagnons.has(a.sprite!)) })),
    ...f.recompenses.map((r) => ({ ...r, type: "perso" as const, possede: false })),
  ];
  route("GET", "/api/children/:enfant/shop", false, ({ f, j }) => boutique(f, j));
  route("POST", "/api/children/:enfant/buy", false, ({ f, j, corps }, rep) => {
    const a = boutique(f, j).find((x) => x.id === corps.itemId);
    if (!a) return erreur(rep, 404, "Cet article n'existe pas.");
    if (a.possede) return erreur(rep, 409, "Tu l'as déjà !");
    if (a.minutes && minutesCetteSemaine(f.bons.filter((b) => b.enfantId === j.enfant.id), Date.now()) + a.minutes > f.limite) return erreur(rep, 409, "Tu as atteint ton temps d'écran pour cette semaine.");
    if (j.points < a.prix) return erreur(rep, 409, "Il te manque des points.");
    j.points -= a.prix;
    if (a.type === "skin") j.skins.add(a.sprite!);
    else if (a.type === "compagnon") j.compagnons.add(a.sprite!);
    else f.bons.push({ id: randomUUID(), enfantId: j.enfant.id, pseudo: j.enfant.pseudo, nom: a.nom, minutes: a.minutes, prix: a.prix, statut: "en_attente", creeLe: Date.now() });
    return etat(f, j);
  });
  route("POST", "/api/children/:enfant/equip", false, ({ f, j, corps }, rep) => {
    const { skin, compagnon } = corps as Equipement;
    if ((skin !== undefined && !j.skins.has(skin)) || (compagnon && !j.compagnons.has(compagnon))) return erreur(rep, 403, "Tu ne l'as pas encore.");
    if (skin !== undefined) j.enfant.skin = skin;
    if (compagnon !== undefined) j.compagnon = compagnon || undefined;
    return etat(f, j);
  });

  route("GET", "/api/parent/overview", true, ({ f }) => vueParent(f));
  route("POST", "/api/parent/vouchers/:id", true, ({ f, p, corps }, rep) => {
    const b = f.bons.find((x) => x.id === p.id);
    if (!b || b.statut !== "en_attente") return erreur(rep, b ? 409 : 404, b ? "Ce bon a déjà été traité." : "Ce bon n'existe pas.");
    b.statut = corps.decision === "valide" ? "valide" : "refuse";
    b.decideLe = Date.now();
    const j = f.enfants.get(b.enfantId);
    if (b.statut === "refuse" && j) j.points += b.prix;
    return vueParent(f);
  });
  route("PUT", "/api/parent/settings", true, ({ f, corps }) => {
    f.limite = Number(corps.limiteEcranMinutes);
    return vueParent(f);
  });
  route("POST", "/api/parent/rewards", true, ({ f, corps }) => {
    f.recompenses.push({ id: randomUUID(), nom: String(corps.nom), prix: Number(corps.prix) });
    return vueParent(f);
  });
  route("DELETE", "/api/parent/rewards/:id", true, ({ f, p }) => {
    f.recompenses = f.recompenses.filter((r) => r.id !== p.id);
    return vueParent(f);
  });

  // Accès réservés aux tests : ils n'existent pas sur le vrai serveur.
  app.post("/__test/reset", async () => {
    remettre();
    return { ok: true };
  });
  app.post("/__test/expirer", async () => {
    seances.clear();
    return { ok: true };
  });
  app.post("/__test/perimer", async () => {
    perimee = true;
    return { ok: true };
  });
  app.post("/__test/reussir", async (req) => {
    const { quetes } = req.body as { quetes: string[] };
    for (const f of familles.values()) for (const j of f.enfants.values()) for (const q of quetes) j.reussies.set(q, { sansFaute: true, niveau: 2 });
    return { ok: true };
  });
  /** Bonne réponse de la question en cours. */
  app.get("/__test/reponse/:cid", async (req, rep) => {
    const e = epreuves.get((req.params as { cid: string }).cid);
    if (!e) return erreur(rep, 404, "Pas d'épreuve.");
    return { reponse: e.file[e.index].q.reponse };
  });

  if (existsSync(clientDir)) await app.register(fastifyStatic, { root: clientDir });
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = await creerServeurFactice();
  const port = Number(process.env.PORT ?? 3920);
  await app.listen({ host: "127.0.0.1", port });
  console.log(`Faux serveur sur http://localhost:${port} (compte ${COMPTE.login} / ${COMPTE.password}, PIN ${COMPTE.pin})`);
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void app.close());
}
