/** Mots de passe, jetons, limites d'essais. */
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Erreur } from "./outils";

const deriver = promisify(scrypt) as (secret: string, sel: Buffer, longueur: number) => Promise<Buffer>;

/** Format stocké : « sel:empreinte », en hexadécimal. */
export async function hacher(secret: string): Promise<string> {
  const sel = randomBytes(16);
  return `${sel.toString("hex")}:${(await deriver(secret, sel, 32)).toString("hex")}`;
}

export async function verifier(secret: string, stocke: string): Promise<boolean> {
  const [sel, empreinte] = stocke.split(":").map((x) => Buffer.from(x, "hex"));
  return timingSafeEqual(await deriver(secret, sel, empreinte.length), empreinte);
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const nouveauJeton = () => randomBytes(32).toString("base64url");
/** Comparaison à temps constant de deux chaînes de longueurs quelconques. */
export const memeSecret = (a: string, b: string) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));

export const ESSAIS_MAX = 10;
export const FENETRE_ESSAIS = 15 * 60_000;

/**
 * Compteur d'essais en mémoire (un seul réplica). L'essai est réservé avant la vérification, pour que des
 * requêtes simultanées ne passent pas toutes ; la fonction rendue le rembourse en cas de succès.
 */
export function limiteur(maintenant: () => number) {
  const compteurs = new Map<string, { n: number; fin: number }>();
  return (...cles: string[]): (() => void) => {
    const t = maintenant();
    if (compteurs.size > 10_000) for (const [cle, c] of compteurs) if (c.fin <= t) compteurs.delete(cle);
    const actifs = cles.map((cle) => {
      const c = compteurs.get(cle);
      return { cle, c: c && c.fin > t ? c : { n: 0, fin: t + FENETRE_ESSAIS } };
    });
    // Rien n'est compté si une clé est déjà pleine : une IP bloquée ne peut plus remplir le compteur des autres.
    if (actifs.some(({ c }) => c.n >= ESSAIS_MAX)) throw new Erreur(429, "Trop d'essais. Réessaie dans un quart d'heure.");
    for (const { cle, c } of actifs) { c.n++; compteurs.set(cle, c); }
    return () => { for (const { c } of actifs) c.n--; };
  };
}
