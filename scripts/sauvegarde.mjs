// Copie cohérente de la base, serveur en marche : $DATA_DIR/quete.db vers $BACKUP_DIR (défaut $DATA_DIR/sauvegardes).
// Les 14 sauvegardes les plus récentes sont gardées.
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const GARDEES = 14;
const donnees = process.env.DATA_DIR || "./data";
const dossier = process.env.BACKUP_DIR || join(donnees, "sauvegardes");
const source = join(donnees, "quete.db");
if (!existsSync(source)) {
  process.stderr.write(`Base introuvable : ${source}\n`);
  process.exit(1);
}
mkdirSync(dossier, { recursive: true });
const cible = join(dossier, `quete-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
// La copie porte un nom provisoire tant qu'elle n'est pas complète.
const provisoire = `${cible}.tmp`;
rmSync(provisoire, { force: true });
const db = new DatabaseSync(source);
db.exec("PRAGMA busy_timeout = 10000");
db.prepare("VACUUM INTO ?").run(provisoire);
db.close();
renameSync(provisoire, cible);

const anciennes = readdirSync(dossier).filter((f) => /^quete-\d{4}-.*Z\.db$/.test(f)).sort().slice(0, -GARDEES);
for (const f of anciennes) rmSync(join(dossier, f));
process.stdout.write(`Sauvegarde : ${cible}\n`);
