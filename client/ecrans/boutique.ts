/** Boutique : tenues, compagnons, bons de temps d'écran et récompenses des parents. */
import { TENUES_EXCLUSIVES } from "../../shared/boutique";
import type { GameState, ShopItem, Voucher } from "../../shared/contract";
import { api } from "../api";
import { animal, bouton, confirmer, fenetre, h, perso } from "../dom";
import { signaler } from "../epreuves/epreuve";
import { persister } from "../reseau";
import { son } from "../son";

const RAYONS: [ShopItem["type"], string][] = [["skin", "Tenues"], ["compagnon", "Compagnons"], ["ecran", "Temps d'écran"], ["perso", "Récompenses"]];
export const STATUTS: Record<Voucher["statut"], string> = { en_attente: "⏳ En attente d'un parent", valide: "✓ Validé", refuse: "✗ Refusé, points rendus" };

const exclusive = (a: ShopItem) => TENUES_EXCLUSIVES.some((t) => t.id === a.id);

export function ouvrirBoutique(etatInitial: GameState, surEtat: (e: GameState) => void): void {
  let etat = etatInitial, articles: ShopItem[] = [], rayon: ShopItem["type"] = "skin";
  const id = etat.enfant.id;
  const f = fenetre("panneau boutique", "Boutique");

  const agir = async (action: () => Promise<GameState>, bruit: "Coin" | "Accept") => {
    try {
      const nouveau = await persister(action);
      if (!nouveau) return;
      etat = nouveau;
      son(bruit);
      surEtat(etat);
      articles = (await persister(() => api.boutique(id))) ?? articles;
      dessiner();
    } catch (e) {
      await signaler(e);
    }
  };

  function carte(a: ShopItem) {
    const porte = a.sprite !== undefined && (a.type === "skin" ? etat.enfant.skin === a.sprite : etat.compagnon === a.sprite);
    const manque = a.prix - etat.points;
    const apercu = a.sprite && a.type === "skin" ? perso(a.sprite, 4) : a.sprite && a.type === "compagnon" ? animal(a.sprite, 4)
      : h("span", { class: `icone ${a.type}`, "aria-hidden": "true" }, a.type === "ecran" ? `${a.minutes} min` : "★");
    let action: HTMLElement;
    if (a.possede && porte && a.type === "compagnon")
      action = h("div", {}, h("p", { class: "porte" }, "✓ Il te suit"), bouton("Laisser au village", () => void agir(() => api.equiper(id, { compagnon: null }), "Accept"), { class: "laisser" }));
    else if (a.possede && porte) action = h("p", { class: "porte" }, "✓ Tu la portes");
    else if (a.possede) action = bouton(a.type === "skin" ? "Porter" : "Emmener", () => void agir(() => api.equiper(id, a.type === "skin" ? { skin: a.sprite } : { compagnon: a.sprite }), "Accept"));
    else if (manque > 0) action = h("button", { type: "button", disabled: true }, `Il te manque ${manque} points`);
    else
      action = bouton("Acheter", async () => {
        const detail = a.type === "ecran" || a.type === "perso" ? " Un parent devra ensuite valider." : "";
        if (await confirmer("Acheter ?", `« ${a.nom} » coûte ${a.prix} points.${detail}`, "Oui, j'achète", "Non")) await agir(() => api.acheter(id, a.id), "Coin");
      }, { class: "principal" });
    return h("li", { class: "article", "data-id": a.id }, apercu, h("h3", {}, a.nom), h("p", { class: "prix" }, !a.possede ? `${a.prix} points` : exclusive(a) ? "★ Trésor gagné" : "À toi"), action);
  }

  function dessiner() {
    const onglets = RAYONS.map(([type, nom]) => bouton(nom, () => {
      rayon = type;
      dessiner();
    }, { "aria-pressed": String(type === rayon), class: "onglet" }));
    const liste = articles.filter((a) => a.type === rayon);
    const bons = rayon === "ecran" || rayon === "perso" ? [...etat.bons].sort((a, b) => b.creeLe - a.creeLe).slice(0, 8) : [];
    const index = RAYONS.findIndex(([t]) => t === rayon);
    f.corps.replaceChildren(
      h("header", { class: "tete" }, h("h2", {}, "Boutique"), h("span", { class: "solde" }, `${etat.points} points`), bouton("Fermer", f.fermer, { class: "fermer" })),
      h("div", { class: "onglets", role: "group", "aria-label": "Rayons" }, ...onglets),
      liste.length ? h("ul", { class: "articles" }, ...liste.map(carte)) : h("p", {}, "Rien dans ce rayon pour le moment."),
      bons.length ? h("section", { class: "mes-bons" }, h("h3", {}, "Mes bons"),
        h("ul", {}, ...bons.map((b) => h("li", { class: b.statut }, h("strong", {}, b.nom), h("span", {}, STATUTS[b.statut]))))) : "",
    );
    (f.corps.querySelectorAll(".onglet")[index] as HTMLElement).focus({ preventScroll: true });
  }

  f.corps.append(h("p", { role: "status" }, "La boutique ouvre…"));
  void persister(() => api.boutique(id)).then((a) => {
    if (!a) return f.fermer();
    articles = a;
    dessiner();
  }).catch(async (e) => {
    f.fermer();
    await signaler(e);
  });
}
