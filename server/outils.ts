/** Ce que partagent les routes. */
import type { DatabaseSync } from "node:sqlite";

export type Contexte = { db: DatabaseSync; maintenant: () => number };

/** Erreur affichable à l'enfant : `{ error }` avec le code HTTP. */
export class Erreur extends Error {
  constructor(readonly statusCode: number, message: string) { super(message); }
}

export type SessionActive = { jeton: string; famille_id: string; identifiant: string; parent_jusqua: number };
export type Enfant = { id: string; famille_id: string; pseudo: string; skin: string; compagnon: string | null; x: number | null; y: number | null };

declare module "fastify" {
  interface FastifyRequest {
    /** Rempli par `connecte` et `parent`. */
    compte: SessionActive;
    /** Rempli par `monEnfant`. */
    enfant: Enfant;
  }
}

export const COOKIE = "quete_session";

/** Schéma d'un objet fermé dont tous les champs sont obligatoires. */
export const objet = (properties: Record<string, object>, required = Object.keys(properties)) =>
  ({ type: "object", additionalProperties: false, properties, required }) as const;
export const chaine = (maxLength: number, minLength = 1) => ({ type: "string", minLength, maxLength }) as const;
export const entier = (minimum: number, maximum: number) => ({ type: "integer", minimum, maximum }) as const;
/** Paramètres d'URL. */
export const ids = (...noms: string[]) => objet(Object.fromEntries(noms.map((n) => [n, chaine(64)])));
