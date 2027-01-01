/** Problèmes à étapes générés (CM2) : chaque problème donne les étapes de la solution. */
import { fr, norm, type Niveau, type Rng } from "./calcul";

export type Type = "etapes" | "proportionnalite" | "durees" | "monnaie";
export type Probleme = { type: Type; enonce: string; question: string; reponse: string; unite: string; etapes: string[]; cours: string; /** Erreurs typiques d'élève. */ pieges?: string[] };
export const TYPES: { id: Type; label: string }[] = [
  { id: "etapes", label: "Problèmes à étapes" }, { id: "proportionnalite", label: "Proportionnalité" },
  { id: "durees", label: "Durées et horaires" }, { id: "monnaie", label: "Monnaie" },
];

const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T,>(r: Rng, xs: T[]) => xs[Math.floor(r() * xs.length)];
const PRENOMS: [string, "Il" | "Elle"][] = [["Léa", "Elle"], ["Julien", "Il"], ["Sarah", "Elle"], ["Lucas", "Il"], ["Inès", "Elle"], ["Hugo", "Il"], ["Chloé", "Elle"], ["Adam", "Il"]];
const eur = (c: number) => `${fr(c / 100, 2)} €`;
const eurNum = (c: number) => fr(c / 100, 2).replace(/,00$/, "");
const hm = (min: number) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
const duree = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, "0")}` : ""}`);

const GEN: Record<Type, (r: Rng) => Probleme> = {
  etapes: (r) => {
    const [p] = pick(r, PRENOMS);
    if (r() < 0.5) {
      const boites = int(r, 3, 9), par = int(r, 6, 24), mange = int(r, 5, boites * par - 1);
      return { type: "etapes", enonce: `${p} achète ${boites} boîtes de ${par} biscuits. Pendant la semaine, la famille en mange ${mange}.`,
        question: "Combien de biscuits reste-t-il ?", reponse: String(boites * par - mange), unite: "biscuits", cours: "calcul/problemes", pieges: [String(boites * par), String(boites * par + mange), String(Math.abs(mange - boites - par))],
        etapes: [`Biscuits achetés : ${boites} × ${par} = ${boites * par}`, `Biscuits restants : ${boites * par} − ${mange} = ${boites * par - mange}`] };
    }
    const eleves = int(r, 20, 30), classes = int(r, 3, 6), car = pick(r, [40, 50, 60]);
    const total = eleves * classes, cars = Math.ceil(total / car);
    return { type: "etapes", enonce: `L'école organise une sortie. Il y a ${classes} classes de ${eleves} élèves. Un car peut transporter ${car} élèves.`,
      question: "Combien de cars faut-il réserver au minimum ?", reponse: String(cars), unite: "cars", cours: "calcul/problemes", pieges: [String(cars - 1), String(cars + 1), String(total)],
      etapes: [`Nombre d'élèves : ${classes} × ${eleves} = ${total}`, `${total} : ${car} = ${Math.floor(total / car)} reste ${total % car}`,
        total % car ? `Des élèves n'ont pas de place : il faut un car de plus, donc ${cars}` : `Pas de reste : ${cars} cars suffisent`] };
  },
  proportionnalite: (r) => {
    const [obj, un] = pick(r, [["cahiers", "cahier"], ["stylos", "stylo"], ["kg de pommes", "kg"]]);
    const n1 = int(r, 2, 6), prix = int(r, 80, 450), k = int(r, 2, 5), n2 = n1 * k;
    return { type: "proportionnalite", enonce: `${n1} ${obj} coûtent ${eur(n1 * prix)}. Le prix est proportionnel à la quantité.`,
      question: `Combien coûtent ${n2} ${obj} ?`, reponse: eurNum(n2 * prix), unite: "€", cours: "calcul/proportionnalite", pieges: [eurNum(n1 * prix + (n2 - n1) * 100), eurNum(n1 * n2 * prix), eurNum(n1 * prix + k * 100)],
      etapes: [`${n2} ${obj}, c'est ${k} fois plus que ${n1}`, `Prix : ${eur(n1 * prix)} × ${k} = ${eur(n2 * prix)}`, `Autre méthode : 1 ${un} coûte ${eur(prix)}, puis × ${n2}`] };
  },
  durees: (r) => {
    const dep = int(r, 7 * 12, 20 * 12) * 5, d = int(r, 3, 48) * 5;
    if (r() < 0.5) return { type: "durees", enonce: `Un train part à ${hm(dep)}. Le trajet dure ${duree(d)}.`,
      question: "À quelle heure arrive-t-il ? (écris par exemple 14 h 05)", reponse: hm(dep + d), unite: "", cours: "calcul/durees", pieges: [hm(dep + d + 60), hm(dep + d - 60), hm(dep + d + 40)],
      etapes: [`${hm(dep)} + ${Math.floor(d / 60)} h = ${hm(dep + Math.floor(d / 60) * 60)}`, `puis + ${d % 60} min = ${hm(dep + d)}`, "Rappel : 1 h = 60 min"] };
    return { type: "durees", enonce: `Un film commence à ${hm(dep)} et se termine à ${hm(dep + d)}.`,
      question: "Combien de minutes dure-t-il ?", reponse: String(d), unite: "min", cours: "calcul/durees", pieges: [String(d + 40), String(d + 60), String(Math.abs(d - 40))],
      etapes: [`De ${hm(dep)} à ${hm(dep + d)} : ${Math.floor(d / 60)} h et ${d % 60} min`, `${Math.floor(d / 60)} × 60 + ${d % 60} = ${d} min`] };
  },
  monnaie: (r) => {
    const [p, pr] = pick(r, PRENOMS);
    const a = int(r, 150, 1200), b = int(r, 150, 1200), billet = a + b > 2000 ? 5000 : pick(r, [2000, 5000]);
    return { type: "monnaie", enonce: `${p} achète un livre à ${eur(a)} et un jeu à ${eur(b)}. ${pr} paie avec un billet de ${billet / 100} €.`,
      question: "Combien lui rend-on ?", reponse: eurNum(billet - a - b), unite: "€", cours: "calcul/problemes", pieges: [eurNum(a + b), eurNum(billet - a), eurNum(billet - a - b + 100)],
      etapes: [`Total : ${eur(a)} + ${eur(b)} = ${eur(a + b)}`, `Monnaie rendue : ${billet / 100} € − ${eur(a + b)} = ${eur(billet - a - b)}`] };
  },
};

/** Niveau 1 : une seule opération, petits nombres. */
function facile(r: Rng): Probleme {
  const [p] = pick(r, PRENOMS);
  const base = { type: "etapes" as const, cours: "calcul/problemes" };
  const k = pick(r, ["ajout", "retrait", "groupes"]);
  if (k === "ajout") { const a = int(r, 5, 40), b = int(r, 3, 30); return { ...base, enonce: `${p} a ${a} billes et en gagne ${b}.`, question: "Combien de billes cela fait-il ?", reponse: String(a + b), unite: "billes", etapes: [`${a} + ${b} = ${a + b}`], pieges: [String(Math.abs(a - b)), String(a + b + 10), String(a + b - 1)] }; }
  if (k === "retrait") { const a = int(r, 20, 60), b = int(r, 3, 19); return { ...base, enonce: `${p} a ${a} images et en donne ${b}.`, question: "Combien d'images reste-t-il ?", reponse: String(a - b), unite: "images", etapes: [`${a} − ${b} = ${a - b}`], pieges: [String(a + b), String(a - b + 10), String(a - b + 1)] }; }
  const a = int(r, 2, 6), b = int(r, 2, 10);
  return { ...base, enonce: `${p} remplit ${a} sachets avec ${b} bonbons dans chaque sachet.`, question: "Combien de bonbons cela fait-il ?", reponse: String(a * b), unite: "bonbons", etapes: [`${a} × ${b} = ${a * b}`], pieges: [String(a + b), String(a * (b + 1)), String(a * (b - 1))] };
}

/** Niveau 3 : trois calculs ou plus à enchaîner, grands nombres. */
function expert(r: Rng): Probleme {
  const c = int(r, 4, 12), e = int(r, 22, 31), a = int(r, 6, 15), place = int(r, 7, 19), car = int(r, 24, 95) * 10;
  const billets = c * e * place, total = billets + car, [p] = pick(r, PRENOMS);
  const base = { type: "etapes" as const, cours: "calcul/problemes" };
  const debut = `L'école ${/^[AEIOUYH]/.test(p) ? `d'${p}` : `de ${p}`} emmène au musée ${c} classes de ${e} élèves et ${a} adultes.`;
  const prix = `${debut} Le billet coûte ${place} € par élève, c'est gratuit pour les adultes. Le car coûte ${fr(car)} €.`;
  const couts = [`Élèves : ${c} × ${e} = ${c * e}`, `Billets : ${c * e} × ${place} = ${fr(billets)} €`, `Total : ${fr(billets)} + ${fr(car)} = ${fr(total)} €`];
  const k = pick(r, ["total", "reste", "cars"]);
  if (k === "total") return { ...base, enonce: prix, question: "Combien coûte la sortie en tout ?", reponse: fr(total), unite: "€", etapes: couts,
    pieges: [fr(billets), fr((c * e + a) * place + car), fr(c * e + car)] };
  if (k === "reste") {
    const aide = int(r, 10, 30) * 10;
    return { ...base, enonce: `${prix} La coopérative de l'école paie ${fr(aide)} €.`, question: "Combien reste-t-il à payer ?", reponse: fr(total - aide), unite: "€",
      etapes: [...couts, `Reste : ${fr(total)} − ${fr(aide)} = ${fr(total - aide)} €`], pieges: [fr(total), fr(total + aide), fr(billets - aide)] };
  }
  const gens = c * e + a, places = pick(r, [45, 50, 55]), cars = Math.ceil(gens / places);
  return { ...base, enonce: `${debut} Un car a ${places} places.`, question: "Combien de cars faut-il au minimum ?", reponse: String(cars), unite: "cars",
    etapes: [`Élèves : ${c} × ${e} = ${c * e}`, `Personnes : ${c * e} + ${a} = ${gens}`, `${gens} : ${places} = ${Math.floor(gens / places)} reste ${gens % places}`, `Il faut ${cars} cars`],
    pieges: [String(cars - 1), String(cars + 1), String(gens)] };
}

export function makeProblemes(n: number, types: Type[], r: Rng = Math.random, niveau: Niveau = 2): Probleme[] {
  return Array.from({ length: n }, () => (niveau === 1 ? facile(r) : niveau === 3 ? expert(r) : GEN[pick(r, types)](r)));
}

const nh = (s: string) => s.toLowerCase().replace(/\s/g, "").replace(":", "h").replace(/^(\d+)h(\d)$/, "$1h0$2").replace(/^(\d+)h$/, "$1h00");
export function checkProbleme(p: Probleme, s: string) {
  if (p.reponse.includes("h")) return nh(s) === nh(p.reponse);
  return norm(s.replace(/€|euros?|minutes?|min|cars?|biscuits?|billes|images|bonbons|personnes/gi, "")) === norm(p.reponse);
}
