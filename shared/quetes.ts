/**
 * Catalogue des quêtes. `pnj` est la clé du personnage (dossier de sprite dans public/assets/heros ou boss).
 * `QUETES_SOURCES` sert au serveur : quels sujets et quels formats tirer pour chaque quête.
 * Les trésors ont un `pnj` « Tresor-<zone> » qui n'est pas un personnage : c'est le coffre d'une zone secrète.
 */
import type { Difficulte, Matiere, Mode, Outil, Quest, Zone } from "./contract";
import type { Format, Sujet } from "./moteur";

export const MODE_FORMATS: Record<Mode, Format[]> = {
  dalles: ["choix"], duel: ["choix", "saisie", "droite", "mots", "ordre"], coffre: ["saisie"], grenouille: ["droite"], mots: ["mots"], gue: ["ordre"],
};

/** `formats` vaut pour tous les niveaux, sauf ceux que `parNiveau` redéfinit. */
type Source = { sujets: Sujet[]; formats: Format[]; parNiveau?: Partial<Record<Difficulte, Format[]>> };
type Fiche = Omit<Quest, "dialogue" | "prerequis" | "matiere" | "zone" | "difficulte" | "niveaux"> & Source
  & { niveaux?: Difficulte[]; prerequis?: string[]; intro: string[]; succes: string[]; echec: string[] };

/** Espace insécable avant ? ! : ; et à l'intérieur des guillemets. */
const typo = (s: string) => s.replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");

export const QUETES: Quest[] = [];
export const QUETES_SOURCES: Record<string, Source> = {};
export const formatsQuete = (id: string, niveau: Difficulte): Format[] => QUETES_SOURCES[id].parNiveau?.[niveau] ?? QUETES_SOURCES[id].formats;

const TOUS: Difficulte[] = [1, 2, 3];

function region(zone: Zone, matiere: Matiere | "toutes", fiches: Fiche[]) {
  for (const { sujets, formats, parNiveau, intro, succes, echec, prerequis = [], niveaux = TOUS, ...q } of fiches) {
    const difficulte = niveaux.includes(2) ? 2 : niveaux[0];
    QUETES.push({ ...q, zone, matiere, prerequis, niveaux, difficulte, dialogue: { intro: intro.map(typo), succes: succes.map(typo), echec: echec.map(typo) } });
    QUETES_SOURCES[q.id] = { sujets, formats, parNiveau };
  }
}

/** ★ : on choisit la réponse ; ★★★ : on l'écrit. */
const CHOISIR_PUIS_ECRIRE: Source["parNiveau"] = { 1: ["choix"], 3: ["saisie"] };

/** La quête d'une zone secrète : ★★★, 8 questions, ouverte par un outil. */
const tresor = (zone: Zone, outil: Outil, tenue: string, sujets: Sujet[], f: Pick<Fiche, "titre" | "pnjNom" | "intro" | "succes" | "echec">): Fiche =>
  ({ ...f, id: `tresor-${zone}`, pnj: `Tresor-${zone}`, mode: "duel", nbQuestions: 8, niveaux: [3], sujets, formats: ["choix", "saisie", "mots"], tresor: { outil, tenue } });

region("village", "toutes", [
  { id: "village-bienvenue", titre: "Les premiers pas", pnj: "OldMan", pnjNom: "Papi Léon", mode: "dalles", nbQuestions: 4, sujets: ["mental", "be"], formats: ["choix"],
    intro: ["Bienvenue au village !", "Ici, on répond avec ses pieds. Regarde les dalles par terre.", "Marche sur la bonne réponse. Essayons ensemble."],
    succes: ["Bravo ! Tu as compris comment marcher sur les dalles.", "Maintenant, va voir les gens qui ont besoin de toi."],
    echec: ["Ce n'est pas grave. Moi aussi, j'ai raté la première fois. Recommence !"] },
  { id: "village-panier", titre: "Le panier de Mamie Rose", pnj: "OldWoman", pnjNom: "Mamie Rose", mode: "duel", nbQuestions: 4, sujets: ["mental", "homophones"], formats: ["choix"],
    intro: ["Oh, un petit limon gluant s'est assis sur mon panier !", "Chaque bonne réponse le fait reculer d'un pas.", "Aide-moi à récupérer mes pommes."],
    succes: ["Le limon est parti faire la sieste. Merci, mon trésor !"],
    echec: ["Il est têtu, ce limon. Respire et essaie encore."] },
]);

region("foret", "francais", [
  { id: "foret-bibliotheque", titre: "Les verbes envolés", pnj: "Monk", pnjNom: "Frère Basile, le bibliothécaire", mode: "coffre", nbQuestions: 6, sujets: ["conjugaison"], formats: ["saisie"],
    intro: ["Catastrophe ! Le vent a emporté les verbes de mes livres.", "Les phrases ne veulent plus rien dire.", "Écris chaque verbe bien conjugué pour le remettre à sa place."],
    succes: ["Mes livres parlent à nouveau. Merci de tout cœur !"],
    echec: ["Les verbes sont farceurs. Relis le temps demandé et reviens."] },
  { id: "foret-herbier", titre: "L'herbier des mots", pnj: "Shaman", pnjNom: "Maëlle, la cueilleuse", mode: "mots", nbQuestions: 6, sujets: ["natures"], formats: ["mots"],
    intro: ["Je range les plantes par famille. Et les mots aussi !", "Des phrases sont gravées sur ces écorces.", "Touche les mots de la famille que je te demande."],
    succes: ["Chaque mot est dans le bon bocal. Quel coup d'œil !"],
    echec: ["Certains mots se ressemblent. Regarde bien leur rôle, puis réessaie."] },
  { id: "foret-pont", titre: "Le pont des phrases", pnj: "Hunter", pnjNom: "Robin, le garde forestier", mode: "mots", nbQuestions: 6, sujets: ["fonctions"], formats: ["mots"],
    intro: ["Le pont s'est démonté cette nuit.", "Chaque planche porte un morceau de phrase.", "Trouve le bon groupe de mots pour le reconstruire."],
    succes: ["Le pont tient bon. Les écureuils te disent merci !"],
    echec: ["Une planche n'était pas à sa place. Cherche d'abord le verbe."] },
  { id: "foret-echos", titre: "La clairière aux échos", pnj: "EggGirl", pnjNom: "Lili l'écho", mode: "dalles", nbQuestions: 6, sujets: ["homophones"], formats: ["choix"],
    intro: ["Ici, l'écho répète les mots. Mais il les écrit n'importe comment !", "Ils se disent pareil, pourtant ils sont différents.", "Marche sur la bonne écriture."],
    succes: ["L'écho a retrouvé l'orthographe. Écoute : bravo, bravo !"],
    echec: ["Essaie de remplacer le mot par un autre. Cette astuce marche souvent."] },
  { id: "foret-affiches", titre: "Les affiches de la fête", pnj: "Villager2", pnjNom: "Nino, le peintre", mode: "duel", nbQuestions: 6, sujets: ["fautes"], formats: ["mots", "saisie"], parNiveau: { 1: ["mots", "choix"] },
    intro: ["La fête de la forêt est demain.", "Un hibou endormi a recopié mes affiches. Il y a des fautes partout !", "Aide-moi à les trouver avant qu'on les accroche."],
    succes: ["Des affiches sans faute ! La fête sera magnifique."],
    echec: ["Relis lentement, mot par mot. Tu vas les repérer."] },
  { id: "foret-grimoire", titre: "Le grimoire du vieux chêne", pnj: "Master", pnjNom: "Maître Sylvain", mode: "coffre", nbQuestions: 6, sujets: ["conjugaison"], formats: ["saisie"], niveaux: [2, 3], prerequis: ["foret-bibliotheque"],
    intro: ["Ce grimoire est fermé par des verbes très anciens.", "Au niveau le plus dur, le passé simple s'en mêle. Il est rusé.", "Écris-les bien et le cadenas s'ouvrira."],
    succes: ["Le grimoire s'ouvre ! Tu parles la langue des vieux chênes."],
    echec: ["Ces verbes-là résistent à tout le monde. Reviens quand tu veux."] },
  { id: "foret-souvenirs", titre: "Le carnet de Pépin", pnj: "EggBoy", pnjNom: "Pépin, le petit rêveur", mode: "coffre", nbQuestions: 6, sujets: ["plus-que-parfait"], formats: ["saisie"],
    intro: ["J'avais écrit mes souvenirs dans un carnet.", "La pluie a effacé les verbes. Que s'était-il passé, déjà ?", "Écris-les au plus-que-parfait pour rouvrir mon carnet."],
    succes: ["Tout me revient ! J'avais oublié à quel point c'était beau."],
    echec: ["Pense à l'auxiliaire à l'imparfait. On réessaie quand tu veux !"] },
  { id: "foret-accords", titre: "Les accords de Kiko", pnj: "Monkey", pnjNom: "Kiko, le singe musicien", mode: "duel", nbQuestions: 6, sujets: ["participe"], formats: ["choix", "saisie"], parNiveau: CHOISIR_PUIS_ECRIRE,
    intro: ["Ouh ouh ! Un champignon a désaccordé ma chanson.", "Les participes passés sonnent faux.", "Aide-moi à les accorder, et la musique reviendra."],
    succes: ["Écoute ça ! Tout est accordé. Tu as une oreille en or."],
    echec: ["Cherche qui commande l'accord. Tu y es presque, reviens !"] },
  { id: "foret-gardien", titre: "Le gardien de la forêt", pnj: "GiantBamboo", pnjNom: "Grand Bambou", mode: "duel", nbQuestions: 15, gardien: true, niveaux: [2],
    sujets: ["conjugaison", "natures", "fonctions", "homophones", "fautes", "plus-que-parfait", "participe"], formats: ["choix", "saisie"], prerequis: ["foret-bibliotheque", "foret-herbier", "foret-pont", "foret-echos"],
    intro: ["Frrrr… Je garde le cristal de la forêt.", "Montre-moi que tu connais les mots.", "Alors, je te le confierai."],
    succes: ["Tes mots sont solides comme des troncs. Prends le cristal vert !"],
    echec: ["La forêt est patiente. Entraîne-toi, puis reviens me voir."] },
  tresor("foret", "hache", "Master", ["conjugaison", "natures", "fonctions", "homophones", "fautes", "plus-que-parfait", "participe"], {
    titre: "La clairière secrète", pnjNom: "Le coffre moussu",
    intro: ["Ta hache a fendu les vieux troncs : une clairière apparaît.", "Sous la mousse dort un coffre que personne n'a ouvert depuis longtemps.", "Des mots sont gravés sur sa serrure. Réponds, et le bois s'écartera."],
    succes: ["Le couvercle se soulève dans un parfum de sève.", "Une tenue t'attendait là, pliée sur un lit de feuilles."],
    echec: ["La mousse recouvre de nouveau la serrure. Reviens quand tu veux."] }),
]);

region("montagne", "maths", [
  { id: "montagne-luge", titre: "La course de luge", pnj: "Eskimo", pnjNom: "Nanouk", mode: "dalles", nbQuestions: 8, sujets: ["mental"], formats: ["choix"],
    intro: ["Ma luge n'avance que si on calcule vite !", "Chaque bonne dalle lui donne de l'élan.", "Trois, deux, un… glisse !"],
    succes: ["Record battu ! Ta tête calcule plus vite que ma luge."],
    echec: ["La neige était molle. Révise tes tables et on repart."] },
  { id: "montagne-chalet", titre: "Les comptes du refuge", pnj: "Woman", pnjNom: "Berthe, la gardienne du refuge", mode: "coffre", nbQuestions: 6, sujets: ["operations"], formats: ["saisie"],
    intro: ["La neige a mouillé mon cahier de comptes.", "Je dois savoir ce qu'il reste dans la réserve.", "Pose les opérations et ouvre mon coffre."],
    succes: ["Les comptes sont justes. Voilà une bonne soupe pour toi !"],
    echec: ["Une retenue s'est cachée. Pose bien les chiffres en colonnes."] },
  { id: "montagne-gourdes", titre: "Le gué gelé", pnj: "NinjaBlue", pnjNom: "Aki, l'éclaireur", mode: "gue", nbQuestions: 3, sujets: ["decimaux"], formats: ["ordre"],
    intro: ["La rivière est à moitié gelée.", "Les pierres portent des nombres à virgule.", "Pose le pied du plus petit au plus grand."],
    succes: ["Pas une goutte dans les bottes. Bien joué !"],
    echec: ["Plouf ! Compare d'abord les parties entières, puis les dixièmes."] },
  { id: "montagne-pizza", titre: "La pizza du sommet", pnj: "Villager3", pnjNom: "Luigi, le cuisinier", mode: "dalles", nbQuestions: 6, sujets: ["fractions-lire"], formats: ["choix"],
    intro: ["Mamma mia ! Les skieurs ont faim.", "Je dois savoir quelle part de pizza reste sur le plat.", "Marche sur la bonne fraction."],
    succes: ["Parfait ! Tout le monde a eu sa part."],
    echec: ["Compte toutes les parts, puis les parts coloriées. Tu vas y arriver."] },
  { id: "montagne-grenouille", titre: "La grenouille des neiges", pnj: "MaskFrog", pnjNom: "Ribbit", mode: "grenouille", nbQuestions: 6, sujets: ["fractions-droite"], formats: ["droite"],
    intro: ["Croâ ! J'ai les pattes gelées.", "Je dois sauter juste, sinon je tombe dans la neige.", "Montre-moi où atterrir sur la ligne graduée."],
    succes: ["Atterrissage parfait ! Mes pattes te disent merci."],
    echec: ["Brrr ! Compte les petits sauts entre 0 et 1, puis recommence."] },
  { id: "montagne-balance", titre: "La balance du marchand", pnj: "Sultan", pnjNom: "Omar, le marchand", mode: "dalles", nbQuestions: 6, sujets: ["fractions-comparer"], formats: ["choix"],
    intro: ["Ma balance est coincée par le givre.", "Deux clients veulent la plus grosse part de fromage.", "Dis-moi quelle fraction est la plus grande."],
    succes: ["Plus de dispute au marché. Tu es un as de la balance !"],
    echec: ["Regarde les dénominateurs. Transforme une fraction, puis réessaie."] },
  { id: "montagne-potion", titre: "La potion qui réchauffe", pnj: "NinjaDark", pnjNom: "Zia, l'apprentie alchimiste", mode: "duel", nbQuestions: 6, sujets: ["fractions-calculer", "fractions-entier"], formats: ["choix", "saisie"], parNiveau: CHOISIR_PUIS_ECRIRE,
    intro: ["Ma potion fume et le chaudron grogne.", "Je dois verser juste la bonne quantité de chaque fiole.", "Calcule les fractions avec moi."],
    succes: ["Elle sent la fraise ! Personne n'aura froid ce soir."],
    echec: ["Pouf, de la fumée verte ! Mets le même dénominateur et on recommence."] },
  { id: "montagne-meunier", titre: "Les sacs du meunier", pnj: "Villager", pnjNom: "Gaspard, le meunier", mode: "coffre", nbQuestions: 6, sujets: ["fractions-quantite"], formats: ["saisie"],
    intro: ["Mon moulin a tourné toute la nuit.", "Je dois partager mes sacs de farine entre les villages.", "Chacun reçoit une fraction. Combien cela fait-il ?"],
    succes: ["Chaque village aura son pain. Tu partages très bien !"],
    echec: ["Partage d'abord en parts égales, puis prends ce qu'il faut."] },
  { id: "montagne-etoiles", titre: "Le compteur d'étoiles", pnj: "RobotGreen", pnjNom: "Bip, le robot astronome", mode: "coffre", nbQuestions: 6, sujets: ["grands-nombres"], formats: ["saisie"],
    intro: ["Bip ! J'ai compté des millions d'étoiles.", "Mes circuits mélangent les chiffres.", "Aide-moi à lire ces très grands nombres."],
    succes: ["Bip bip bravo ! Mon catalogue du ciel est réparé."],
    echec: ["Bip. Range les chiffres par trois. Nouvelle tentative autorisée."] },
  { id: "montagne-telepherique", titre: "Le téléphérique en panne", pnj: "Inspector", pnjNom: "Inspectrice Vera", mode: "coffre", nbQuestions: 6, sujets: ["problemes"], formats: ["saisie"],
    intro: ["Le téléphérique refuse de démarrer.", "Il veut qu'on résolve les petits problèmes du carnet de bord.", "Lis deux fois, puis calcule."],
    succes: ["Il repart ! Les randonneurs vont rentrer pour le goûter."],
    echec: ["Cherche ce qu'il faut calculer en premier. Tu peux le faire."] },
  { id: "montagne-igloo", titre: "Les plans de l'igloo", pnj: "Cavegirl", pnjNom: "Nava, la bâtisseuse", mode: "duel", nbQuestions: 6, sujets: ["geometrie"], formats: ["choix", "saisie"], parNiveau: CHOISIR_PUIS_ECRIRE,
    intro: ["Je construis un grand igloo pour les moutons.", "Il me faut des formes, des mesures et des angles justes.", "Sinon, le toit va glisser !"],
    succes: ["L'igloo tient debout. Les moutons ont déjà emménagé."],
    echec: ["Un bloc de travers, ça arrive. Relis les mesures et recommence."] },
  { id: "montagne-meteo", titre: "Le bulletin du guetteur", pnj: "NinjaEskimo", pnjNom: "Pio, le guetteur des neiges", mode: "duel", nbQuestions: 6, sujets: ["donnees"], formats: ["choix", "saisie"], parNiveau: CHOISIR_PUIS_ECRIRE,
    intro: ["Chut… je surveille la montagne depuis mon poste.", "J'ai tout noté : la neige, les skieurs, les pommes du village.", "Un esprit brouille mes graphiques. Lis-les avec moi !"],
    succes: ["Bulletin envoyé ! Le village saura quoi faire. Merci, guetteur !"],
    echec: ["Le brouillard était épais. Lis bien le titre et les nombres, puis reviens."] },
  { id: "montagne-troupeau", titre: "Le troupeau de Bréva", pnj: "Cavegirl2", pnjNom: "Bréva, la bergère", mode: "dalles", nbQuestions: 6, sujets: ["multiples"], formats: ["choix"],
    intro: ["Mes moutons rentrent par petits groupes égaux.", "S'il en reste un tout seul, il boude toute la nuit.", "Aide-moi à trouver les bons nombres !"],
    succes: ["Tous au chaud, et personne ne boude. Bravo !"],
    echec: ["Bêê ! Récite la table dans ta tête, et on recommence."] },
  { id: "montagne-forge", titre: "La forge aux virgules", pnj: "FighterWhite", pnjNom: "Ferrand, le forgeron", mode: "coffre", nbQuestions: 6, sujets: ["decimaux-calcul"], formats: ["saisie"],
    intro: ["Je forge des clous, des fers et des clochettes.", "Une virgule mal placée, et mon clou devient aussi long qu'une épée !", "Calcule juste pour ouvrir mon coffre à outils."],
    succes: ["Chaque clou a la bonne taille. Quelle précision !"],
    echec: ["La virgule a glissé. Regarde le rang de chaque chiffre, puis réessaie."] },
  { id: "montagne-gardien", titre: "Le gardien des sommets", pnj: "GiantBlueSamurai", pnjNom: "Samouraï des glaces", mode: "duel", nbQuestions: 15, gardien: true, niveaux: [2],
    sujets: ["mental", "operations", "decimaux", "grands-nombres", "problemes", "geometrie", "fractions-lire", "fractions-comparer", "fractions-calculer", "fractions-quantite", "donnees", "multiples", "decimaux-calcul"], formats: ["choix", "saisie"],
    prerequis: ["montagne-luge", "montagne-chalet", "montagne-pizza", "montagne-meunier"],
    intro: ["Je veille sur le cristal des neiges.", "Les nombres sont mon art. Sont-ils le tien ?", "Voyons cela dans un duel amical."],
    succes: ["Je m'incline. Le cristal bleu est à toi !"],
    echec: ["Tu progresses. La montagne t'attend, reviens quand tu veux."] },
  tresor("montagne", "pioche", "NinjaDark", ["mental", "operations", "decimaux", "grands-nombres", "problemes", "geometrie", "fractions-lire", "fractions-droite", "fractions-entier", "fractions-comparer", "fractions-calculer", "fractions-quantite", "donnees", "multiples", "decimaux-calcul"], {
    titre: "La mine oubliée", pnjNom: "Le coffre de cristal",
    intro: ["Ta pioche a brisé les rochers : une galerie s'enfonce dans la montagne.", "Des mineurs ont laissé leur coffre tout au fond, à la lueur des cristaux.", "Sa serrure ne tourne que si les comptes sont justes."],
    succes: ["Clac ! Les cristaux s'illuminent tous à la fois.", "Dans le coffre, une tenue taillée pour les profondeurs. Elle est à toi."],
    echec: ["La lanterne faiblit. Remonte prendre l'air, puis redescends."] }),
]);

region("ruines", "histoire", [
  { id: "ruines-revolution", titre: "La statue sans mémoire", pnj: "Noble", pnjNom: "Dame Olympe", mode: "dalles", nbQuestions: 6, sujets: ["histoire-t1"], formats: ["choix"],
    intro: ["Cette statue a oublié la République et l'Empire.", "Si on lui raconte, elle retrouvera la parole.", "Choisis les bonnes réponses sur les dalles."],
    succes: ["La statue sourit. Elle se souvient de tout !"],
    echec: ["Elle fronce un peu les sourcils. Relis la fiche et reviens."] },
  { id: "ruines-ecole", titre: "La cloche de l'ancienne école", pnj: "Princess", pnjNom: "Mademoiselle Jeanne", mode: "duel", nbQuestions: 6, sujets: ["histoire-t2"], formats: ["choix"],
    intro: ["La vieille cloche de l'école ne sonne plus.", "Elle attend qu'on parle des débuts de la République à l'école.", "Réveille-la avec tes réponses."],
    succes: ["Ding, dong ! La classe peut commencer."],
    echec: ["La cloche dort encore. Un nouvel essai la réveillera."] },
  { id: "ruines-locomotive", titre: "Le train endormi", pnj: "Villager4", pnjNom: "Émile, le mécanicien", mode: "gue", nbQuestions: 3, sujets: ["histoire-t3"], formats: ["ordre"], niveaux: [1, 2],
    intro: ["Ma locomotive est tombée en panne au bord de la rivière.", "Les pierres du gué portent les grandes inventions et les grands droits.", "Pose-les dans l'ordre du temps pour m'apporter du charbon."],
    succes: ["Tchou tchou ! Elle repart à toute vapeur."],
    echec: ["Demande-toi ce qui vient avant. Tu peux retraverser."] },
  { id: "ruines-lettres", titre: "Les lettres du grenier", pnj: "Child", pnjNom: "Petit Louis", mode: "duel", nbQuestions: 6, sujets: ["histoire-t4"], formats: ["choix"],
    intro: ["J'ai trouvé une boîte de vieilles lettres.", "Mon arrière-arrière-grand-père écrivait pendant la guerre de 1914.", "Aide-moi à comprendre ce qu'il a vécu."],
    succes: ["Maintenant, je comprends ses lettres. Merci beaucoup."],
    echec: ["C'est une histoire longue. Relisons ensemble et réessaie."] },
  { id: "ruines-radio", titre: "La radio cachée", pnj: "Knight", pnjNom: "Lucie, la gardienne du musée", mode: "dalles", nbQuestions: 6, sujets: ["histoire-t5"], formats: ["choix"],
    intro: ["Au musée, une vieille radio grésille.", "Elle vient de la Seconde Guerre mondiale.", "Retrouve les bons repères pour régler le son."],
    succes: ["On entend enfin la voix. La mémoire est sauvée."],
    echec: ["Ça grésille encore. Prends ton temps, puis recommence."] },
  { id: "ruines-capsule", titre: "La capsule du temps", pnj: "KnightGold", pnjNom: "Sacha, l'archéologue", mode: "gue", nbQuestions: 3, sujets: ["histoire-t6"], formats: ["ordre"],
    intro: ["J'ai déterré une capsule du temps !", "Les objets datent d'après 1945.", "Range-les du plus ancien au plus récent."],
    succes: ["La capsule est classée. Le musée va l'exposer."],
    echec: ["Les dates se mélangent vite. Essaie encore, tu es sur la piste."] },
  { id: "ruines-gardien", titre: "Le gardien des siècles", pnj: "GiantRacoonGold", pnjNom: "Raton Doré", mode: "duel", nbQuestions: 15, gardien: true, niveaux: [2],
    sujets: ["histoire-t1", "histoire-t2", "histoire-t3", "histoire-t4", "histoire-t5", "histoire-t6"], formats: ["choix", "saisie"],
    prerequis: ["ruines-revolution", "ruines-ecole", "ruines-lettres", "ruines-radio"],
    intro: ["Hé hé ! Je collectionne les souvenirs brillants.", "Le cristal des ruines est dans ma cachette.", "Raconte-moi l'Histoire et je te le donne."],
    succes: ["Quelle mémoire ! Tiens, le cristal doré est à toi."],
    echec: ["Il me reste des histoires à entendre. Reviens me les raconter."] },
  tresor("ruines", "marteau", "Sultan", ["histoire-t1", "histoire-t2", "histoire-t3", "histoire-t4", "histoire-t5", "histoire-t6"], {
    titre: "La crypte scellée", pnjNom: "Le coffre scellé",
    intro: ["Ton marteau a abattu le mur fissuré : un escalier descend sous les ruines.", "Au fond de la crypte, un coffre porte un sceau couvert de poussière.", "Il ne s'ouvre qu'à ceux qui se souviennent de l'Histoire."],
    succes: ["Le sceau se brise et la poussière s'envole.", "Une tenue précieuse repose à l'intérieur. La crypte te la confie."],
    echec: ["Le sceau tient encore. Révise tes repères et redescends."] }),
]);

region("port", "anglais", [
  { id: "port-perroquet", titre: "Le perroquet voyageur", pnj: "Boy", pnjNom: "Tim, le mousse", mode: "dalles", nbQuestions: 6, sujets: ["be"], formats: ["choix"],
    intro: ["Hello ! Mon perroquet ne parle qu'anglais.", "Il oublie toujours le verbe « to be ».", "Aide-le à finir ses phrases."],
    succes: ["« You are great ! » Il t'aime bien."],
    echec: ["Il rigole, mais il est gentil. Try again !"] },
  { id: "port-valises", titre: "Les valises du capitaine", pnj: "SamuraiBlue", pnjNom: "Captain Blue", mode: "duel", nbQuestions: 6, sujets: ["have"], formats: ["choix", "saisie"], parNiveau: CHOISIR_PUIS_ECRIRE,
    intro: ["Mon bateau part ce soir.", "Je dois dire ce que chacun a dans sa valise.", "Utilise « have » et « has » avec moi."],
    succes: ["All aboard ! Personne n'a rien oublié."],
    echec: ["Attention à he, she et it. Un nouvel essai ?"] },
  { id: "port-spectacle", titre: "Le spectacle sur le quai", pnj: "LionBoy", pnjNom: "Leo, l'acrobate", mode: "duel", nbQuestions: 6, sujets: ["can"], formats: ["choix", "saisie"], parNiveau: CHOISIR_PUIS_ECRIRE,
    intro: ["Ce soir, c'est le grand spectacle !", "Je dois annoncer ce que chaque artiste sait faire.", "Aide-moi avec « can » et « can't »."],
    succes: ["Le public applaudit. You can do it, and you did it !"],
    echec: ["Souviens-toi : « can » ne change jamais. Recommence."] },
  { id: "port-bouteille", titre: "La bouteille à la mer", pnj: "NinjaGreen", pnjNom: "Maya, la plongeuse", mode: "coffre", nbQuestions: 6, sujets: ["be", "can"], formats: ["saisie"], niveaux: [2, 3], prerequis: ["port-perroquet"],
    intro: ["J'ai repêché un coffre avec un message anglais.", "Il y a des questions et des réponses à compléter.", "Écris les bons mots pour ouvrir la serrure."],
    succes: ["Clic ! Dedans, il y a une carte au trésor."],
    echec: ["La serrure reste fermée. Regarde qui parle, puis réessaie."] },
  { id: "port-marche", titre: "Le marché aux poissons", pnj: "NinjaYellow", pnjNom: "Sunny, la marchande", mode: "dalles", nbQuestions: 6, sujets: ["be", "have"], formats: ["choix"],
    intro: ["Des touristes anglais arrivent sur le port.", "Ils posent plein de questions sur mes poissons.", "Aide-moi à leur répondre."],
    succes: ["Ils ont tout acheté ! Thank you so much !"],
    echec: ["Pas de souci. Les touristes reviennent demain, et toi aussi."] },
  { id: "port-gardien", titre: "Le gardien du port", pnj: "GiantFrog", pnjNom: "King Frog", mode: "duel", nbQuestions: 15, gardien: true, niveaux: [2],
    sujets: ["be", "have", "can"], formats: ["choix", "saisie"], prerequis: ["port-perroquet", "port-valises", "port-spectacle", "port-marche"],
    intro: ["Ribbit ! I am the King of the port.", "Cela veut dire : je suis le roi du port.", "Parle anglais avec moi pour gagner mon cristal."],
    succes: ["Well done ! Le cristal de la mer est à toi."],
    echec: ["Entraîne-toi encore un peu. See you soon !"] },
  tresor("port", "rame", "NinjaYellow", ["be", "have", "can"], {
    titre: "L'île au trésor", pnjNom: "Le coffre du capitaine",
    intro: ["Ta rame à la main, tu accostes sur une île que la carte oubliait.", "Un coffre dépasse du sable, au pied d'un grand rocher.", "Le vieux capitaine parlait anglais : sa serrure aussi."],
    succes: ["« Well done, sailor ! » semble dire le grincement du coffre.", "La tenue du capitaine est à toi. Bon retour au port !"],
    echec: ["La marée monte. Rame jusqu'au port et reviens plus tard."] }),
]);

region("village", "toutes", [
  { id: "village-final", titre: "La fête des quatre cristaux", pnj: "TenguRed", pnjNom: "Tengu Rouge", mode: "duel", nbQuestions: 20, gardien: true, niveaux: [3],
    sujets: ["conjugaison", "homophones", "natures", "fonctions", "mental", "problemes", "fractions-calculer", "geometrie", "histoire-t1", "histoire-t4", "histoire-t5", "be", "can", "plus-que-parfait", "participe", "donnees", "multiples", "decimaux-calcul"], formats: ["choix", "saisie"],
    prerequis: ["foret-gardien", "montagne-gardien", "ruines-gardien", "port-gardien"],
    intro: ["Tu as réuni les quatre cristaux !", "Pour allumer la grande lanterne, il reste un dernier défi.", "Il mélange tout ce que tu as appris. Je crois en toi."],
    succes: ["La lanterne brille sur tout le pays.", "Le village fête son héros. Bravo !"],
    echec: ["La lanterne a fait une petite étincelle. Repose-toi et réessaie."] },
]);
