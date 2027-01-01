/** Base SQLite : ouverture, migrations numérotées et transactions. */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** Une entrée par version, jamais modifiée après livraison : on en ajoute à la fin. Les instants sont en millisecondes. */
export const MIGRATIONS: string[] = [
  // 1 : schéma initial
  `
  CREATE TABLE familles (
    id TEXT PRIMARY KEY, identifiant TEXT NOT NULL UNIQUE, mot_de_passe TEXT NOT NULL, pin TEXT NOT NULL,
    limite_ecran INTEGER NOT NULL, creee_le INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE sessions (
    jeton TEXT PRIMARY KEY, famille_id TEXT NOT NULL REFERENCES familles(id) ON DELETE CASCADE,
    expire_le INTEGER NOT NULL, parent_jusqua INTEGER NOT NULL DEFAULT 0
  ) STRICT;
  CREATE TABLE enfants (
    id TEXT PRIMARY KEY, famille_id TEXT NOT NULL REFERENCES familles(id) ON DELETE CASCADE,
    pseudo TEXT NOT NULL, skin TEXT NOT NULL, compagnon TEXT, x REAL, y REAL, cree_le INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX enfants_famille ON enfants(famille_id);
  CREATE TABLE epreuves (
    id TEXT PRIMARY KEY, enfant_id TEXT NOT NULL UNIQUE REFERENCES enfants(id) ON DELETE CASCADE,
    quete_id TEXT, zone TEXT NOT NULL, graine INTEGER NOT NULL, empreinte TEXT NOT NULL,
    file TEXT NOT NULL, position INTEGER NOT NULL, coeurs INTEGER NOT NULL,
    points INTEGER NOT NULL, erreurs INTEGER NOT NULL, finie INTEGER NOT NULL, expire_le INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE reussites (
    enfant_id TEXT NOT NULL REFERENCES enfants(id) ON DELETE CASCADE, quete_id TEXT NOT NULL,
    sans_faute INTEGER NOT NULL, PRIMARY KEY (enfant_id, quete_id)
  ) STRICT;
  CREATE TABLE reponses (
    enfant_id TEXT NOT NULL REFERENCES enfants(id) ON DELETE CASCADE, matiere TEXT NOT NULL, cours TEXT,
    juste INTEGER NOT NULL, cree_le INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX reponses_enfant ON reponses(enfant_id);
  -- Registre des points : le solde d'un enfant est la somme de ses mouvements, il n'est stocké nulle part ailleurs.
  CREATE TABLE mouvements (
    id INTEGER PRIMARY KEY, enfant_id TEXT NOT NULL REFERENCES enfants(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('gain','achat','remboursement')), montant INTEGER NOT NULL,
    reference TEXT NOT NULL, jour TEXT NOT NULL, reduit INTEGER NOT NULL DEFAULT 0, cree_le INTEGER NOT NULL,
    UNIQUE (enfant_id, type, reference)
  ) STRICT;
  CREATE TABLE possessions (
    enfant_id TEXT NOT NULL REFERENCES enfants(id) ON DELETE CASCADE, article TEXT NOT NULL,
    PRIMARY KEY (enfant_id, article)
  ) STRICT;
  CREATE TABLE bons (
    id TEXT PRIMARY KEY, enfant_id TEXT NOT NULL REFERENCES enfants(id) ON DELETE CASCADE,
    nom TEXT NOT NULL, minutes INTEGER, prix INTEGER NOT NULL,
    statut TEXT NOT NULL CHECK (statut IN ('en_attente','valide','refuse')), cree_le INTEGER NOT NULL, decide_le INTEGER
  ) STRICT;
  CREATE INDEX bons_enfant ON bons(enfant_id);
  CREATE TABLE recompenses (
    id TEXT PRIMARY KEY, famille_id TEXT NOT NULL REFERENCES familles(id) ON DELETE CASCADE,
    nom TEXT NOT NULL, prix INTEGER NOT NULL
  ) STRICT;
  `,
  // 2 : niveaux au choix, domaines, badges (uniquement additive). Les listes sont les difficultés de la 0.1.
  `
  ALTER TABLE reussites ADD COLUMN niveau INTEGER NOT NULL DEFAULT 2;
  UPDATE reussites SET niveau = 1 WHERE quete_id IN ('village-bienvenue', 'village-panier', 'montagne-pizza', 'port-perroquet');
  UPDATE reussites SET niveau = 3 WHERE quete_id IN ('foret-grimoire', 'port-bouteille', 'village-final');
  -- Ce qui est figé au début d'une épreuve. Une épreuve ouverte en 0.1 n'a pas de sujets : elle est à recommencer.
  ALTER TABLE epreuves ADD COLUMN niveau INTEGER NOT NULL DEFAULT 2;
  ALTER TABLE epreuves ADD COLUMN sujets TEXT;
  ALTER TABLE epreuves ADD COLUMN formats TEXT;
  ALTER TABLE epreuves ADD COLUMN nb INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE epreuves ADD COLUMN coeurs_max INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE epreuves ADD COLUMN domaine TEXT;
  CREATE TABLE badges (
    enfant_id TEXT NOT NULL REFERENCES enfants(id) ON DELETE CASCADE, domaine TEXT NOT NULL, obtenu_le INTEGER NOT NULL,
    PRIMARY KEY (enfant_id, domaine)
  ) STRICT;
  -- On note les domaines coupés : tout est actif par défaut, y compris un domaine ajouté plus tard.
  CREATE TABLE domaines_coupes (
    enfant_id TEXT NOT NULL REFERENCES enfants(id) ON DELETE CASCADE, domaine TEXT NOT NULL,
    PRIMARY KEY (enfant_id, domaine)
  ) STRICT;
  `,
  // 3 : maîtrise (uniquement additive). Chaque réussite déjà enregistrée compte une fois, à son niveau.
  `
  CREATE TABLE reussites_niveaux (
    enfant_id TEXT NOT NULL REFERENCES enfants(id) ON DELETE CASCADE, quete_id TEXT NOT NULL, niveau INTEGER NOT NULL,
    nombre INTEGER NOT NULL, sans_faute INTEGER NOT NULL, PRIMARY KEY (enfant_id, quete_id, niveau)
  ) STRICT;
  INSERT INTO reussites_niveaux SELECT enfant_id, quete_id, niveau, 1, sans_faute FROM reussites;
  `,
];

export function ouvrirBase(dossier: string): DatabaseSync {
  mkdirSync(dossier, { recursive: true });
  const db = new DatabaseSync(join(dossier, "quete.db"));
  db.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
  const { user_version: version } = db.prepare("PRAGMA user_version").get() as { user_version: number };
  MIGRATIONS.slice(version).forEach((sql, i) => transaction(db, () => db.exec(`${sql}; PRAGMA user_version = ${version + i + 1};`)));
  return db;
}

/** Tout ou rien. `travail` doit être synchrone : aucune autre requête ne peut alors s'intercaler. */
export function transaction<T>(db: DatabaseSync, travail: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const resultat = travail();
    db.exec("COMMIT");
    return resultat;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
