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
