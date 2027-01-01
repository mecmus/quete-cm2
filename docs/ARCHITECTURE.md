# Architecture des Gardiens du Savoir (dépôt quete-cm2)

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

## Règles de la 0.2
docs/V0.2.md fait foi. Ce qui suit dit comment elles sont tenues.

- **Fichiers partagés livrés au client** (`contract.ts`, `professeurs.ts`, `quetes.ts`, `domaines.ts`, `regles.ts`, `boutique.ts`, `points.ts`) : ni moteur ni JSON de contenu à l'exécution (`client/paquet.test.ts`).
- **Niveaux** : `Quest.niveaux`, formats éventuellement redéfinis par niveau dans `QUETES_SOURCES`. Gardiens ★★, final et trésors ★★★. La frise des inventions (t3) n'a que cinq années : pas de ★★★ au gué.
- **Programme** : `shared/regles.ts` calcule les statuts et les sujets tirés. Une quête du village dont tous les sujets sont coupés, comme un entraînement dans une région coupée, pioche dans les domaines actifs. Le gardien compte les réussites parmi les quêtes actives de sa région, quelles qu'elles soient.
- **Épreuve figée** : sujets, formats, niveau, nombre de questions et coeurs sont enregistrés avec la graine ; un changement de réglage ne la touche pas. Un examen se reconnaît à son `domaine` : `genererExamen` (moteur) le compose à partir de la même graine, son `niveau` enregistré (★★) ne sert qu'au bonus et à la réussite.
- **Réussites** : meilleur niveau par quête, et par examen sous la clé `examen-<domaine>`. Les outils se déduisent des badges. Les tenues de trésor sont des `possessions`, listées par la boutique seulement une fois gagnées.
- **Base** : migrations 2 (`niveau`, colonnes d'épreuve, `badges`, `domaines_coupes`) et 3 (`reussites_niveaux` : réussites et sans-faute par niveau), uniquement additives. Les niveaux restent des entiers sans contrainte, pour accueillir ★★★★.

## Écrans de la 0.2
- `client/ecrans/logique.ts` : tout ce que les écrans déduisent de `GameState` (niveaux, cristaux, issue d'un examen, programme). Sans DOM, testé seul.
- Le client n'invente ni droit ni statut : outils, badges, domaines actifs et gains viennent du serveur.
- `e2e/factice-epreuves.ts` reprend les règles et les messages de `server/epreuves.ts` ; `e2e/reel.spec.ts` vérifie l'accord avec le vrai serveur.

## Points
- Bonne réponse : ★ 5, ★★ 13, ★★★ 30. Question revenue après une erreur : la moitié (arrondi inférieur).
- Réussite à un niveau jamais atteint : points complets et bonus du niveau (25 / 75 / 200) moins celui du meilleur niveau déjà réussi. Sans aucune erreur : +50 % de ce bonus (arrondi au plus proche).
- Sinon, une part des points de réponses (arrondi inférieur), sans bonus : 10 % à un niveau maîtrisé (réussi sans faute ou deux fois, dépassé, ou badge de l'examen), 30 % dans les autres cas (rejeu, échec, entraînement). Plafond : **75 points par jour et par enfant** (jour Europe/Paris).
- `shared/points.ts` choisit le tarif en un seul endroit, pour le crédit comme pour le gain affiché.
- 3 coeurs par quête, examen et entraînement, 5 pour un gardien ; +1 avec l'amulette (sauf entraînement). À 0 coeur l'épreuve s'arrête, on peut recommencer aussitôt.
- Examen : 3 questions ★ puis 5 ★★, chacune payée à son niveau ; bonus ★★ ; badge et outil s'il est réussi avec une erreur au plus.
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
| POST `/api/children/:id/challenges` | `{questId, niveau?}` (défaut : le plus bas), `{training: Zone}` ou `{examen: Domaine}` -> `Challenge` |
| POST `/api/children/:id/challenges/:cid/answer` | `{index, answer}` -> `AnswerResult` |
| GET `/api/children/:id/lecons/:domaine` | -> `FicheLecon[]` |
| PUT `/api/parent/children/:id/domaines` (parent) | `{domaines: Domaine[]}` (au moins un) -> `ParentOverview` |
| GET `/api/children/:id/shop` | -> `ShopItem[]` |
| POST `/api/children/:id/buy` | `{itemId}` -> `GameState` |
| POST `/api/children/:id/equip` | `{skin?, compagnon?}` -> `GameState` ; `compagnon: null` : le héros repart seul |
| GET `/api/parent/overview` (parent) | -> `ParentOverview` |
| POST `/api/parent/vouchers/:id` (parent) | `{decision:"valide"|"refuse"}` -> `ParentOverview` |
| PUT `/api/parent/settings` (parent) | `{limiteEcranMinutes}` -> `ParentOverview` |
| POST `/api/parent/rewards`, DELETE `/api/parent/rewards/:id` (parent) | `{nom,prix}` -> `ParentOverview` |

## Gitflow
Identique à revisions-cm2 : `feature/<issue>-<slug>` vers `develop` par PR, `release/X.Y.0` vers `main`, étiquette, retour dans `develop`. Commits conventionnels. CI verte obligatoire.
