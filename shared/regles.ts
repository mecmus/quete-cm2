/** Programme choisi par le parent : quelles quêtes sont ouvertes et de quels sujets elles tirent leurs questions. */
import type { Outil, Quest, QuestStatus, Zone } from "./contract";
import { SUJETS_DOMAINE } from "./domaines";
import type { Sujet } from "./moteur";
import type { Domaine } from "./professeurs";
import { QUETES, QUETES_SOURCES } from "./quetes";

const QUETES_POUR_UN_GARDIEN = 4;

const sujetsActifs = (actifs: Domaine[]) => actifs.flatMap((d) => SUJETS_DOMAINE[d]);
/** Les deux quêtes d'accueil du village restent toujours jouables. */
const duVillage = (q: Quest) => q.zone === "village" && !q.gardien;
const gardienDeRegion = (q: Quest) => !!q.gardien && q.zone !== "village";
const ordinaire = (q: Quest) => !q.gardien && !q.tresor;

/**
 * Les sujets où tirer les questions d'une quête, domaines coupés exclus ; vide : hors programme.
 * Une quête du village dont tous les sujets sont coupés pioche dans tout ce qui reste actif.
 */
export function tirage(q: Quest, actifs: Domaine[]): Sujet[] {
  const permis = sujetsActifs(actifs);
  const sujets = QUETES_SOURCES[q.id].sujets.filter((s) => permis.includes(s));
  return sujets.length || !duVillage(q) ? sujets : permis;
}

/** Les sujets d'un entraînement : ceux de la région (des quatre pour le village), sinon tout ce qui reste actif. */
export function sujetsEntrainement(zone: Zone, actifs: Domaine[]): Sujet[] {
  const permis = sujetsActifs(actifs);
  const quetes = QUETES.filter((q) => (zone === "village" ? q.zone !== "village" : q.zone === zone));
  const sujets = [...new Set(quetes.flatMap((q) => QUETES_SOURCES[q.id].sujets))].filter((s) => permis.includes(s));
  return sujets.length ? sujets : permis;
}

export function statuts(faites: { has(id: string): boolean }, actifs: Domaine[], outils: Outil[]): Map<string, QuestStatus> {
  const hors = new Set(QUETES.filter((q) => !tirage(q, actifs).length).map((q) => q.id));
  const ouverte = (q: Quest) => {
    if (q.tresor) return outils.includes(q.tresor.outil);
    if (!gardienDeRegion(q)) return q.prerequis.every((id) => faites.has(id) || hors.has(id));
    const region = QUETES.filter((x) => x.zone === q.zone && ordinaire(x) && !hors.has(x.id));
    return region.filter((x) => faites.has(x.id)).length >= Math.min(QUETES_POUR_UN_GARDIEN, region.length);
  };
  return new Map(QUETES.map((q) => [q.id, hors.has(q.id) ? "hors_programme" : faites.has(q.id) ? "reussie" : ouverte(q) ? "disponible" : "verrouillee"]));
}
