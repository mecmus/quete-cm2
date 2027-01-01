# Architecture des Gardiens du Savoir (Quête CM2)

## Principes
1. **Le serveur fait foi.** Il tire les questions, corrige, calcule les points et débite la boutique. Le client ne reçoit jamais la bonne réponse avant d'avoir répondu.
2. **Le jeu d'abord.** On répond avec le héros (marcher sur une dalle, frapper, sauter), pas dans un formulaire, sauf quand il faut écrire un nombre ou un mot.
3. **L'erreur apprend.** Une erreur affiche la règle issue de la fiche de cours et la question revient en fin d'épreuve. On ne perd jamais de points acquis.
4. **Données minimales.** Un pseudo par enfant, pas d'e-mail, pas de nom réel, pas de traceur, aucune ressource tierce chargée.

## Pile
| Partie | Choix | Raison |
|---|---|---|
| Client | TypeScript, Vite, Phaser 3.90 (monde), DOM/CSS (textes, menus) | navigateur, tactile et clavier ; textes lisibles et accessibles |
| Serveur | Node 22, Fastify 5 | une seule image, sert aussi le client compilé |
| Base | SQLite via `node:sqlite` (WAL), fichier `$DATA_DIR/quete.db` | un volume, aucune dépendance native ; **1 seul réplica, stratégie Recreate** |
| Contenu | `shared/content/*.json` et générateurs repris de revisions-cm2 | contenu déjà sourcé |

Un seul `package.json`. Dossiers : `shared/` (contrat, contenu, moteur, quêtes), `server/`, `client/`, `public/assets/`, `scripts/`, `deploy/`, `e2e/`.
APK Android : non retenu. Le jeu est une PWA installable sur l'écran d'accueil.

## Monde
Une carte de 96 x 72 tuiles de 16 px. Village au centre et quatre régions reliées par des chemins :
| Région (`zone`) | Matière | Décor | Gardien |
|---|---|---|---|
| `foret` ouest | français | herbe sombre, sapins | GiantBamboo |
| `montagne` nord | maths | neige | GiantBlueSamurai |
| `ruines` est | histoire | sable, statues | GiantRacoonGold |
| `port` sud | anglais | plage, eau, ponton | GiantFrog |
| `village` centre | toutes | herbe claire, maisons, boutique | TenguRed (final) |

Chaque région a au moins 4 quêtes données par des personnages, puis un gardien (15 questions mêlées de la région) qui remet un **cristal**. Les 4 cristaux ouvrent le combat final au village. Toutes les régions sont accessibles dès le début.
Des monstres errent hors du village : les toucher lance un entraînement court (3 questions). L'épée coupe les buissons, sans gain.

## Épreuves (`mode`)
| Mode | Format de question | Mise en scène |
|---|---|---|
| `dalles` | choix | arène : le héros marche sur la dalle A/B/C/D |
| `duel` | choix ou saisie | bonne réponse : le héros frappe ; erreur : le monstre frappe |
| `coffre` | saisie | cadenas à ouvrir, pavé numérique si `clavier: "nombre"` |
| `grenouille` | droite | la grenouille saute sur la demi-droite graduée |
| `mots` | mots | toucher les mots de la phrase gravée |
| `gue` | ordre | traverser la rivière en posant les pierres dans l'ordre |

Le mode est la mise en scène ; le **format** décide de l'interaction. Un `duel` accepte tous les formats.

## Points
- Bonne réponse : difficulté 1 = 10, 2 = 20, 3 = 35. Question revenue après une erreur : la moitié (arrondi inférieur).
- Quête réussie pour la première fois : bonus 50 / 100 / 200 selon la difficulté. Sans aucune erreur : +50 % du bonus.
- Quête rejouée, entraînement ou épreuve échouée : 30 % des points de réponses, sans bonus, plafonné à **150 points par jour et par enfant** (jour Europe/Paris).
- 3 coeurs par quête et entraînement, 5 pour un gardien. À 0 coeur l'épreuve s'arrête, on peut recommencer aussitôt.
- Les points sont crédités à la fin de l'épreuve, dans une transaction, une seule fois.

## Boutique
- `skin` : apparence, définitive. `compagnon` : animal qui suit le héros, définitif.
- `ecran` : bon de temps d'écran (15, 30, 60 min). Débit immédiat, statut `en_attente`, un parent valide ou refuse. Refus = remboursement. Limite hebdomadaire en minutes réglée par le parent (défaut 120, semaine du lundi, bons en attente compris).
- `perso` : récompense créée par le parent (nom, prix), même circuit de validation. C'est le point d'extension pour « autre à définir plus tard ».
- Le site ne déverrouille pas l'appareil : le bon est une promesse que le parent applique.

## Comptes et sécurité
- Le site est public sur Internet : créer une famille exige `SIGNUP_CODE` (variable d'environnement ; absente = création fermée).
- Famille : identifiant, mot de passe (8 caractères min), PIN parent (4 à 8 chiffres). scrypt avec sel, comparaison à temps constant.
- Session : jeton aléatoire de 32 octets, haché en base, cookie `quete_session` HttpOnly, Secure (sauf développement), SameSite=Strict, 180 jours. `X-Requested-With: quete` obligatoire sur toute requête non GET.
- Mode parent : le PIN ouvre 10 minutes sur la session. Exigé pour créer ou supprimer un enfant, valider, régler, créer des récompenses.
- Limites : 10 essais par 15 min pour connexion, création et PIN, **par famille/identifiant et par IP**. `trustProxy` activé.
- Chaque accès à un enfant vérifie qu'il appartient à la famille de la session (404 sinon).
- Une seule épreuve ouverte par enfant, expirée après 2 h. Répondre deux fois au même index renvoie 409.
- En-têtes : CSP `default-src 'self'` (img `data: blob:`, style `'unsafe-inline'`), nosniff, no-referrer, frame-ancestors none. Corps limité à 32 Ko.
- `GET /healthz` : 200 si la base répond. Journaux sans mot de passe, PIN ni cookie.

## API
Types dans `shared/contract.ts`, qui fait foi. Erreurs : `{ error: string }` en français, affichable à l'enfant.
| Méthode et chemin | Corps -> réponse |
|---|---|
| GET `/api/session` | -> `Session` (200 même déconnecté) |
| POST `/api/family` | `{signupCode,login,password,pin}` -> `Session` |
| POST `/api/login`, `/api/logout` | `{login,password}` -> `Session` |
| POST `/api/parent/unlock`, `/api/parent/lock` | `{pin}` -> `Session` |
| POST `/api/children` (parent) | `{pseudo,skin}` -> `Session` |
| DELETE `/api/children/:id` (parent) | -> `Session` |
| GET `/api/children/:id/state` | -> `GameState` |
| PUT `/api/children/:id/position` | `Position` -> 204 |
| POST `/api/children/:id/challenges` | `{questId}` ou `{training: Zone}` -> `Challenge` |
| POST `/api/children/:id/challenges/:cid/answer` | `{index, answer}` -> `AnswerResult` |
| GET `/api/children/:id/shop` | -> `ShopItem[]` |
| POST `/api/children/:id/buy` | `{itemId}` -> `GameState` |
| POST `/api/children/:id/equip` | `{skin?, compagnon?}` -> `GameState` ; `compagnon: null` : le héros repart seul |
| GET `/api/parent/overview` (parent) | -> `ParentOverview` |
| POST `/api/parent/vouchers/:id` (parent) | `{decision:"valide"|"refuse"}` -> `ParentOverview` |
| PUT `/api/parent/settings` (parent) | `{limiteEcranMinutes}` -> `ParentOverview` |
| POST `/api/parent/rewards`, DELETE `/api/parent/rewards/:id` (parent) | `{nom,prix}` -> `ParentOverview` |

## Gitflow
Identique à revisions-cm2 : `feature/<issue>-<slug>` vers `develop` par PR, `release/X.Y.0` vers `main`, étiquette, retour dans `develop`. Commits conventionnels. CI verte obligatoire.
