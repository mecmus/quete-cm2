/** Un professeur par domaine, chacun dans sa maison. Sans import de contenu : ce fichier est livré au client. */
import type { Matiere, Zone } from "./contract";

export const DOMAINES = ["conjugaison", "grammaire", "orthographe", "calcul", "fractions", "geometrie", "histoire", "anglais"] as const;
export type Domaine = (typeof DOMAINES)[number];
export type Outil = "hache" | "pioche" | "marteau" | "rame" | "epee" | "arc" | "amulette" | "bottes";

export type Professeur = {
  domaine: Domaine; matiere: Matiere; titre: string;
  /** Dossier de public/assets/heros. */
  sprite: string; nom: string; zone: Zone; outil: Outil; outilNom: string; accueil: string[];
};

export const PROFESSEURS: Professeur[] = [
  { domaine: "conjugaison", matiere: "francais", titre: "Conjugaison", sprite: "OldMan2", nom: "Maître Verbo", zone: "village", outil: "hache", outilNom: "la hache du bûcheron", accueil: ["Entre, entre ! Ici, les verbes changent d'habit selon le temps.", "Écoute ma leçon, puis montre-moi ce que tu sais."] },
  { domaine: "orthographe", matiere: "francais", titre: "Orthographe", sprite: "SorcererOrange", nom: "Dame Plume", zone: "village", outil: "epee", outilNom: "la grande épée", accueil: ["Bienvenue ! Une seule lettre peut tout changer.", "Ouvre l'œil : les mots adorent se déguiser."] },
  { domaine: "calcul", matiere: "maths", titre: "Nombres et calcul", sprite: "Samurai", nom: "Maître Abaque", zone: "village", outil: "pioche", outilNom: "la pioche du mineur", accueil: ["Bonjour ! Les nombres sont comme des pierres : bien posés, ils tiennent debout.", "On révise, puis tu me montres ?"] },
  { domaine: "geometrie", matiere: "maths", titre: "Géométrie et problèmes", sprite: "OldMan3", nom: "Professeur Équerre", zone: "village", outil: "bottes", outilNom: "les bottes de l'arpenteur", accueil: ["Ah, de la visite ! Ici, on mesure, on trace et on cherche.", "Un problème, c'est une petite enquête."] },
  { domaine: "grammaire", matiere: "francais", titre: "Grammaire", sprite: "Monk2", nom: "Frère Syntaxe", zone: "foret", outil: "arc", outilNom: "l'arc de la forêt", accueil: ["Chut ! Écoute la phrase : chaque mot y a son métier.", "Apprenons à les reconnaître."] },
  { domaine: "fractions", matiere: "maths", titre: "Fractions", sprite: "Villager5", nom: "Cheffe Tartine", zone: "montagne", outil: "amulette", outilNom: "l'amulette du cœur", accueil: ["Tu as faim ? Je partage tout en parts égales !", "Les fractions, c'est l'art du partage."] },
  { domaine: "histoire", matiere: "histoire", titre: "Histoire", sprite: "SorcererBlack", nom: "Archiviste Chronos", zone: "ruines", outil: "marteau", outilNom: "le marteau de l'archéologue", accueil: ["Entre dans mes archives. Le passé a beaucoup à raconter.", "Écoute bien, puis remonte le temps avec moi."] },
  { domaine: "anglais", matiere: "anglais", titre: "Anglais", sprite: "Tengu2", nom: "Captain Lily", zone: "port", outil: "rame", outilNom: "la rame du capitaine", accueil: ["Hello, sailor! Ça veut dire « Bonjour, marin ! »", "Learn with me, et la mer sera à toi."] },
];
