# Quête CM2

Jeu d'aventure en vue de dessus, dans le navigateur : l'enfant explore un monde, reçoit des quêtes et montre ses acquis de CM2 dans des épreuves ludiques. Les points gagnés dépendent de la difficulté et se dépensent dans une boutique (tenues, bons de temps d'écran validés par un parent).

Contenu pédagogique repris de [revisions-cm2](https://github.com/mecmus/revisions-cm2). Graphismes et sons : Ninja Adventure Asset Pack, Pixel-Boy et AAA (CC0).

## Lancer en local

Il faut Node 22.13 ou plus récent.

    npm ci
    npm run dev                      # serveur sur 3000, client Vite sur 5173 (proxy /api)

    npm run build && npm start       # comme en production, sur http://localhost:3000

`PORT` change le port du serveur (le proxy de développement vise 3000). Lancer `npm start` depuis la racine du dépôt.

## Tester

    npm run lint
    npm run typecheck
    npm test
    npm run e2e                      # Playwright : ordinateur et tablette, avec le faux serveur (port 3920)

Jouer sans le vrai serveur : `npm run factice`, puis http://localhost:3920 (compte dupont / motdepasse, code parent 1234 ; données en mémoire). Captures d'écran : `CAPTURES=dossier npm run e2e`.

## Structure

    shared/contract.ts     contrat client-serveur (fait foi)
    shared/content/        fiches et banques de questions (copie de revisions-cm2)
    shared/generateurs/    générateurs d'exercices, aléatoire injectable
    shared/moteur.ts       FullQuestion : difficultés, choix, correction
    shared/quetes.ts       catalogue des quêtes et table quête -> sujets/formats
    shared/points.ts       barème, bonus, plafond, semaine (Europe/Paris)
    server/                Fastify (pour l'instant : /healthz et fichiers statiques)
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
