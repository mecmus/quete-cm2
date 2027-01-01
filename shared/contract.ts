/** Contrat entre le client et le serveur. Fait foi : toute évolution passe par docs/ARCHITECTURE.md. */
export type Zone = "village" | "foret" | "montagne" | "ruines" | "port";
export type Matiere = "francais" | "maths" | "histoire" | "anglais";
export type Difficulte = 1 | 2 | 3;
export type Mode = "dalles" | "duel" | "coffre" | "grenouille" | "mots" | "gue";

export type Visuel =
  | { type: "pizza" | "barre"; num: number; den: number }
  | { type: "droite"; den: number; max: number; marque?: number };

type Base = { consigne: string; enonce?: string; indices?: string[]; visuel?: Visuel; difficulte: Difficulte };
/** Question envoyée au client : ne contient jamais la réponse. */
export type PublicQuestion = Base &
  (
    | { format: "choix"; choix: string[] } // réponse : le texte choisi
    | { format: "saisie"; clavier: "nombre" | "fraction" | "texte"; unite?: string } // réponse : le texte écrit
    | { format: "droite"; den: number; max: number } // réponse : numérateur du point, en chaîne
    | { format: "mots"; mots: string[] } // réponse : indices des mots
    | { format: "ordre"; items: { id: string; texte: string }[] } // réponse : ids dans l'ordre
  );
export type Answer = string | number[] | string[];

/** Question complète, réservée au serveur. */
export type FullQuestion = {
  publique: PublicQuestion;
  corriger: (a: Answer) => boolean;
  /** Bonne réponse lisible par un enfant. */
  solution: string;
  explication: string;
  /** Identifiant de fiche dans cours.json. */
  cours?: string;
};

export type Quest = {
  id: string; zone: Zone; matiere: Matiere | "toutes"; titre: string;
  /** Clé du personnage dans la carte. */
  pnj: string; pnjNom: string;
  mode: Mode; difficulte: Difficulte; nbQuestions: number;
  gardien?: boolean;
  /** Quêtes à réussir avant. */
  prerequis: string[];
  dialogue: { intro: string[]; succes: string[]; echec: string[] };
};

export type Child = { id: string; pseudo: string; skin: string };
export type Session = { connecte: boolean; login?: string; parentJusqua?: number; enfants: Child[]; creationOuverte: boolean };
export type Position = { x: number; y: number };
/** Corps de `equip`. `compagnon: null` : le héros laisse son compagnon au village. */
export type Equipement = { skin?: string; compagnon?: string | null };
export type QuestStatus = "verrouillee" | "disponible" | "reussie";
export type Voucher = {
  id: string; enfantId: string; pseudo: string; nom: string; minutes?: number; prix: number;
  statut: "en_attente" | "valide" | "refuse"; creeLe: number; decideLe?: number;
};
export type GameState = {
  enfant: Child; points: number; pointsCumules: number; reductibleRestantAujourdhui: number;
  quetes: { id: string; statut: QuestStatus; sansFaute: boolean }[];
  cristaux: Zone[]; skins: string[]; compagnons: string[]; compagnon?: string;
  position?: Position; bons: Voucher[];
};

export type Challenge = { id: string; mode: Mode; zone: Zone; questId?: string; coeurs: number; total: number; index: number; question: PublicQuestion };
export type Fiche = { titre: string; regle: string; exemple?: string; astuce?: string };
export type AnswerResult = {
  correct: boolean; solution: string; explication: string; fiche?: Fiche; coeurs: number;
  /** Présent tant que l'épreuve continue. */
  suivante?: { index: number; total: number; question: PublicQuestion };
  fin?: { reussie: boolean; points: number; bonus: number; sansFaute: boolean; cristal?: Zone; plafondAtteint: boolean; etat: GameState };
};

export type ShopItem = {
  id: string; type: "skin" | "compagnon" | "ecran" | "perso"; nom: string; prix: number; minutes?: number;
  /** Clé de sprite pour skin et compagnon. */
  sprite?: string; possede: boolean;
};
export type ParentOverview = {
  limiteEcranMinutes: number; bons: Voucher[]; recompenses: { id: string; nom: string; prix: number }[];
  enfants: { enfant: Child; points: number; pointsCumules: number; minutesCetteSemaine: number;
    matieres: { matiere: Matiere; reponses: number; justes: number }[]; notionsARevoir: { cours: string; titre: string; erreurs: number }[] }[];
};
