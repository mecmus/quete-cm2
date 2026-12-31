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

## Structure

    shared/contract.ts     contrat client-serveur (fait foi)
    shared/content/        fiches et banques de questions (copie de revisions-cm2)
    shared/generateurs/    générateurs d'exercices, aléatoire injectable
    shared/moteur.ts       FullQuestion : difficultés, choix, correction
    shared/quetes.ts       catalogue des quêtes et table quête -> sujets/formats
    shared/points.ts       barème, bonus, plafond, semaine (Europe/Paris)
    server/                Fastify (pour l'instant : /healthz et fichiers statiques)
    client/                Vite (le jeu Phaser viendra ici)
    public/assets/         graphismes et sons
    docs/ARCHITECTURE.md   conception

Utiliser le moteur côté serveur :

    genererSerie({ ...QUETES_SOURCES[quete.id], difficulte: quete.difficulte, n: quete.nbQuestions })

Seul `publique` part vers le client. Les identifiants d'une question à ranger sont attribués après le mélange.
