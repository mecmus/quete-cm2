/** Musique et sons. Le choix « muet » est la seule chose retenue sur l'appareil. */
export type Effet = "Accept" | "Cancel" | "Coin" | "GameOver" | "Gold1" | "Hit" | "Jump" | "Menu1" | "PowerUp1" | "Secret1" | "Success1" | "Success2" | "Sword";
export type Piste = "village" | "aventure" | "combat" | "final";

const CLE = "quete-muet";
let muet = typeof localStorage !== "undefined" && localStorage.getItem(CLE) === "1";
let piste: Piste | undefined;
let lecteur: HTMLAudioElement | undefined;

function relancer() {
  if (!lecteur) return;
  if (muet || document.hidden) lecteur.pause();
  else void lecteur.play().catch(() => {}); // le navigateur attend un premier geste
}

export function musique(p: Piste) {
  if (p === piste) return;
  piste = p;
  lecteur?.pause();
  lecteur = new Audio(`/assets/musique/${p}.ogg`);
  lecteur.loop = true;
  lecteur.volume = 0.25;
  relancer();
}

export function son(e: Effet) {
  if (muet) return;
  const a = new Audio(`/assets/sons/${e}.wav`);
  a.volume = 0.4;
  void a.play().catch(() => {});
}

export const estMuet = () => muet;
export function basculerMuet() {
  muet = !muet;
  localStorage.setItem(CLE, muet ? "1" : "0");
  relancer();
  return muet;
}

export function brancherSons() {
  for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => lecteur?.paused && relancer(), { capture: true });
  document.addEventListener("visibilitychange", relancer);
}
