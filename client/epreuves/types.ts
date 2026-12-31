import type { Answer, PublicQuestion, Zone } from "../../shared/contract";

export type Contexte<F extends PublicQuestion["format"] = PublicQuestion["format"]> = {
  question: Extract<PublicQuestion, { format: F }>;
  skin: string;
  zone: Zone;
  /** Clé du personnage gardien, s'il y en a un. */
  gardien?: string;
  index: number;
  total: number;
  /** L'enfant a choisi : à n'appeler qu'une fois par question. */
  repondre(a: Answer): void;
};

/** Une question mise en scène. */
export type Mise = {
  el: HTMLElement;
  focus(): void;
  /** Animation de réussite ou d'erreur. */
  reagir(correct: boolean): Promise<void>;
  detacher?(): void;
};
export type FabriqueMise = (c: Contexte) => Mise;
