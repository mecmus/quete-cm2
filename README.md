# Les Gardiens du Savoir

Jeu d'aventure en vue de dessus, dans le navigateur : l'enfant explore un monde, reçoit des quêtes et montre ses acquis de CM2 dans des épreuves ludiques. Les points gagnés dépendent de la difficulté et se dépensent dans une boutique (tenues, bons de temps d'écran validés par un parent).

Contenu pédagogique repris de [revisions-cm2](https://github.com/mecmus/revisions-cm2). Graphismes et sons : Ninja Adventure Asset Pack, Pixel-Boy et AAA (CC0).

Le monde : un village et quatre régions, huit maisons de professeurs où l'on entre, et quatre lieux secrets que les outils gagnés permettent d'ouvrir (docs/V0.2.md). Le dépôt et les noms techniques gardent `quete-cm2`.

L'image de l'accueil est composée à partir des planches du jeu : `python3 scripts/accueil.py` (Pillow).

## Lancer en local

Il faut Node 22.13 ou plus récent.

    npm ci
    npm run dev                      # serveur sur 3000, client Vite sur 5173 (proxy /api)

    npm run build && npm start       # comme en production, sur http://localhost:3000

Lancer `npm start` depuis la racine du dépôt.

## Variables d'environnement

| Variable | Défaut | Rôle |
|---|---|---|
| `SIGNUP_CODE` | absente | Code exigé pour créer une famille. Absente ou vide : la création est fermée. Choisir un code long. |
| `PORT` | `3000` | Port d'écoute (le proxy de développement vise 3000). |
| `DATA_DIR` | `./data` | Dossier de la base `quete.db` (`/data` dans l'image). |
| `NODE_ENV` | absente | `development` retire l'attribut `Secure` du cookie (`npm run dev` le fait). Ne jamais l'utiliser en production. |
| `BACKUP_DIR` | `$DATA_DIR/sauvegardes` | Dossier des sauvegardes. |

Le serveur ne croit `X-Forwarded-For` que s'il vient d'un relais du réseau privé (l'ingress). Un seul réplica : la base est un fichier et les limites d'essais sont en mémoire.

## Sauvegarder

    DATA_DIR=./data node scripts/sauvegarde.mjs    # serveur en marche ou non ; garde les 14 dernières copies

Restaurer : arrêter le serveur, supprimer `quete.db-wal` et `quete.db-shm`, puis recopier la sauvegarde sur `quete.db`.

## Tester

    npm run lint
    npm run typecheck
    npm test
    npm run e2e                      # Playwright : ordinateur et tablette, avec le faux serveur (port 3920)
    npm run e2e:reel                 # Playwright : parcours complet avec le vrai serveur compilé (port 3930, base temporaire)

La première fois : `npx playwright install chromium`.

Jouer sans le vrai serveur : `npm run factice`, puis http://localhost:3920 (compte dupont / motdepasse, code parent 1234 ; données en mémoire). Captures d'écran : `CAPTURES=dossier npm run e2e`.

## Structure

    shared/contract.ts     contrat client-serveur (fait foi)
    shared/content/        fiches et banques de questions (copie de revisions-cm2)
    shared/generateurs/    générateurs d'exercices, aléatoire injectable
    shared/moteur.ts       FullQuestion : difficultés, choix, correction
    shared/quetes.ts       catalogue des quêtes et table quête -> sujets/formats
    shared/points.ts       barème, bonus, plafond, semaine (Europe/Paris)
    shared/boutique.ts     tenues, compagnons, bons d'écran et leurs prix
    server/                Fastify et SQLite : API, comptes, épreuves, boutique, espace parent
    client/monde/          carte, scène Phaser, commandes, repères
    client/epreuves/       les six mises en scène et la correction
    client/ecrans/         connexion, jeu, boutique, journal, espace parent
    client/api.ts          appels au serveur
    e2e/                   faux serveur, tests Playwright, captures
    public/assets/         graphismes et sons
    docs/ARCHITECTURE.md   conception

Utiliser le moteur côté serveur :

    genererSerie({ ...QUETES_SOURCES[quete.id], difficulte: quete.difficulte, n: quete.nbQuestions })

Seul `publique` part vers le client. Les identifiants d'une question à ranger sont attribués après le mélange.
