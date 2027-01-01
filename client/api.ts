/** Tous les appels au serveur. Types : shared/contract.ts. */
import type { AnswerResult, Answer, Challenge, Difficulte, Domaine, Equipement, FicheLecon, GameState, ParentOverview, Position, Session, ShopItem, Zone } from "../shared/contract";

/** Le serveur a répondu « non » avec un message affichable. */
export class ErreurApi extends Error {
  constructor(message: string, readonly statut: number) {
    super(message);
  }
}
/** Pas de réponse exploitable : on pourra réessayer. */
export class ErreurReseau extends Error {
  constructor() {
    super("La connexion est coupée. Vérifie le Wi-Fi, puis réessaie.");
  }
}
/** La session n'est plus valable : retour à l'écran de connexion. */
export class SessionPerdue extends Error {
  constructor() {
    super("Tu as été déconnecté. Reconnecte-toi.");
  }
}

let surSessionPerdue: () => void = () => {};
export const quandSessionPerdue = (f: () => void) => (surSessionPerdue = f);

/** `garder` : la requête part même si la page se ferme ou se recharge. */
async function requete(methode: string, chemin: string, corps?: unknown, garder = false): Promise<Response> {
  try {
    return await fetch(`/api${chemin}`, {
      method: methode,
      credentials: "same-origin",
      cache: "no-store",
      keepalive: garder,
      signal: AbortSignal.timeout(15000),
      headers: { ...(methode !== "GET" && { "X-Requested-With": "quete" }), ...(corps !== undefined && { "Content-Type": "application/json" }) },
      body: corps === undefined ? undefined : JSON.stringify(corps),
    });
  } catch {
    throw new ErreurReseau();
  }
}

async function appel<T>(methode: string, chemin: string, corps?: unknown, garder?: boolean): Promise<T> {
  const rep = await requete(methode, chemin, corps, garder);
  if (rep.status >= 500) throw new ErreurReseau();
  if (rep.status === 204) return undefined as T;
  let donnees: unknown;
  try {
    donnees = await rep.json();
  } catch {
    throw new ErreurReseau();
  }
  if (rep.ok) return donnees as T;
  // 401 ou 403 : la session est-elle morte, ou seulement le mode parent ?
  if ((rep.status === 401 || rep.status === 403) && chemin !== "/login" && chemin !== "/family") {
    const s = await requete("GET", "/session").then((r) => r.json() as Promise<Session>).catch(() => undefined);
    if (s && !s.connecte) {
      surSessionPerdue();
      throw new SessionPerdue();
    }
  }
  throw new ErreurApi((donnees as { error?: string }).error ?? "Quelque chose n'a pas marché.", rep.status);
}

const enfant = (id: string) => `/children/${encodeURIComponent(id)}`;

export const api = {
  session: () => appel<Session>("GET", "/session"),
  creerFamille: (c: { signupCode: string; login: string; password: string; pin: string }) => appel<Session>("POST", "/family", c),
  connecter: (login: string, password: string) => appel<Session>("POST", "/login", { login, password }),
  deconnecter: () => appel<Session>("POST", "/logout"),
  ouvrirParent: (pin: string) => appel<Session>("POST", "/parent/unlock", { pin }),
  fermerParent: () => appel<Session>("POST", "/parent/lock"),
  ajouterEnfant: (pseudo: string, skin: string) => appel<Session>("POST", "/children", { pseudo, skin }),
  supprimerEnfant: (id: string) => appel<Session>("DELETE", enfant(id)),
  etat: (id: string) => appel<GameState>("GET", `${enfant(id)}/state`),
  position: (id: string, p: Position) => appel<void>("PUT", `${enfant(id)}/position`, p, true),
  commencer: (id: string, quoi: { questId: string; niveau?: Difficulte } | { training: Zone } | { examen: Domaine }) => appel<Challenge>("POST", `${enfant(id)}/challenges`, quoi),
  repondre: (id: string, cid: string, index: number, answer: Answer) => appel<AnswerResult>("POST", `${enfant(id)}/challenges/${encodeURIComponent(cid)}/answer`, { index, answer }),
  lecon: (id: string, domaine: Domaine) => appel<FicheLecon[]>("GET", `${enfant(id)}/lecons/${domaine}`),
  boutique: (id: string) => appel<ShopItem[]>("GET", `${enfant(id)}/shop`),
  acheter: (id: string, itemId: string) => appel<GameState>("POST", `${enfant(id)}/buy`, { itemId }),
  equiper: (id: string, choix: Equipement) => appel<GameState>("POST", `${enfant(id)}/equip`, choix),
  parent: () => appel<ParentOverview>("GET", "/parent/overview"),
  decider: (id: string, decision: "valide" | "refuse") => appel<ParentOverview>("POST", `/parent/vouchers/${encodeURIComponent(id)}`, { decision }),
  reglerDomaines: (id: string, domaines: Domaine[]) => appel<ParentOverview>("PUT", `/parent${enfant(id)}/domaines`, { domaines }),
  reglerLimite: (limiteEcranMinutes: number) => appel<ParentOverview>("PUT", "/parent/settings", { limiteEcranMinutes }),
  ajouterRecompense: (nom: string, prix: number) => appel<ParentOverview>("POST", "/parent/rewards", { nom, prix }),
  retirerRecompense: (id: string) => appel<ParentOverview>("DELETE", `/parent/rewards/${encodeURIComponent(id)}`),
};
