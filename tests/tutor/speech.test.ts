import { expect, test } from "vitest";
import { asksToStop, stripPhantomCalls } from "../../src/tutor/speech.ts";

test("l'élève demande seulement d'arrêter, ou demande autre chose en même temps", () => {
  for (const s of ["Arrête arrête arrête arrête.", "Stop", "Attends deux secondes", "arrete toi"]) expect(asksToStop(s)).toBe(true);
  for (const s of ["Attends, comment tu passes de ça à ça ?", "Ne t'arrête pas", "Stop, reprends depuis le début", "Explique les index"]) expect(asksToStop(s)).toBe(false);
});
test("les appels d'outils récités (anciennes séances) sont retirés, le reste est intact", () => {
  expect(stripPhantomCalls("Presque instantané.\n\n*calls write_text*\n\nSans index, c'est long.")).toBe("Presque instantané.\n\nSans index, c'est long.");
  expect(stripPhantomCalls("A *calls draw_diagram* B")).toBe("A B");
  expect(stripPhantomCalls("Pour ta table ? *Appel thinker pour générer la commande*")).toBe("Pour ta table ?");
  expect(stripPhantomCalls("Puis [write_step(id=\"s1\", number=1)] ensuite")).toBe("Puis ensuite");
  for (const t of ["2 * x * 3 ", "la fonction write_file existe", "On calcule 2 * a puis b * 3, et on appelle ça le produit"]) expect(stripPhantomCalls(t)).toBe(t);
});

import { dropOpener, isSmallTalk } from "../../src/tutor/speech.ts";
test("politesses : la voix répond seule, sans leçon", () => {
  for (const t of ["Merci beaucoup !", "Salut", "Salut, ça va ?", "OK, ça marche. Bah en fait, c'est très clair, merci.", "Non merci", "À bientôt !", "Au revoir, bonne soirée"]) expect(isSmallTalk(t), t).toBe(true);
});
test("dès qu'il y a autre chose que des politesses, le cerveau répond", () => {
  for (const t of ["Oui merci", "Salut. Les index SQL", "Merci, et la suite ?", "Ok", "Oui", "Merci mais j'ai pas compris", "Salut, tu peux m'expliquer LTL ?", ""]) expect(isSmallTalk(t), t).toBe(false);
});
test("début de leçon : les formules d'accueil déjà dites par la voix sont retirées (vues en vrai)", () => {
  expect(dropOpener("Bien sûr, je te la refais plus simplement ! Imagine un film.")).toBe("Je te la refais plus simplement ! Imagine un film.");
  expect(dropOpener("Salut ! Excellente question ! Un index, c'est un sommaire.")).toBe("Un index, c'est un sommaire.");
  expect(dropOpener("D'accord, alors, on part de la table.")).toBe("On part de la table.");
});
test("début de leçon : le contenu n'est jamais touché", () => {
  for (const t of ["Oui, c'est exactement ça.", "Un index, c'est un sommaire.", "Superposons les deux courbes.", "D'accord !", "Parfaitement équilibré, l'arbre reste court."]) expect(dropOpener(t)).toBe(t);
});
