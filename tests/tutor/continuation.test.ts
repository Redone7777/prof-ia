import { expect, test } from "vitest";
import { asksToStop, CONTINUE_PROMPT, endsWithQuestion, MAX_AUTO_CONTINUE, nextNudge, phantomCalls, shouldContinue, stripPhantomCalls, WRITE_PROMPT } from "../../src/tutor/continuation.ts";

test("une fin de tour par une question à l'élève = le prof attend sa réponse", () => {
  expect(endsWithQuestion("Tu veux qu'on fasse un exemple ?")).toBe(true);
  expect(endsWithQuestion("C'est clair pour toi ?  ")).toBe(true);
  expect(endsWithQuestion("On essaie « toujours » ? »")).toBe(true);
  expect(endsWithQuestion("Le premier opérateur, c'est le prochain état.")).toBe(false);
  expect(endsWithQuestion("Pour modéliser ça, on dit que la demande entraîne la réponse. Est-ce que")).toBe(false);
});
test("relance quand le prof s'arrête en plein milieu, pas quand il pose sa question", () => {
  expect(shouldContinue("Le premier opérateur, c'est le prochain état.", 0)).toBe(true);
  expect(shouldContinue("Tu suis ?", 0)).toBe(false);
  expect(shouldContinue("   ", 0)).toBe(false);
});
test("relances limitées par question", () => {
  expect(shouldContinue("Et ensuite.", MAX_AUTO_CONTINUE - 1)).toBe(true);
  expect(shouldContinue("Et ensuite.", MAX_AUTO_CONTINUE)).toBe(false);
});

const turn = (o: Partial<Parameters<typeof nextNudge>[0]>) => nextNudge({ turnText: "", realCalls: 0, autoCount: 0, studentText: "Explique les index", ...o });
test("des outils récités au lieu d'être appelés : on demande d'écrire vraiment, même après une question finale", () => {
  const text = "Un index évite de tout lire.\n\n*calls write_text*\n\nSans index, c'est long.\n\n*calls write_step*\n\nTu veux un exemple ?";
  expect(phantomCalls(text)).toBe(2);
  expect(turn({ turnText: text })).toBe(WRITE_PROMPT);
  expect(turn({ turnText: text, autoCount: MAX_AUTO_CONTINUE })).toBeNull();
});
test("si les outils ont vraiment été appelés, pas de rappel à l'ordre", () => {
  expect(turn({ turnText: "*calls write_text* Voilà. Tu suis ?", realCalls: 1 })).toBeNull();
  expect(turn({ turnText: "*calls write_text* Voilà.", realCalls: 1 })).toBe(CONTINUE_PROMPT);
});
test("l'élève a demandé d'arrêter : le prof n'est jamais relancé", () => {
  for (const s of ["Arrête arrête arrête arrête.", "Stop", "Attends deux secondes", "arrete toi"]) {
    expect(asksToStop(s)).toBe(true);
    expect(turn({ turnText: "Ça marche, je m'arrête là.", studentText: s })).toBeNull();
    expect(turn({ turnText: "*calls write_step* Voilà.", studentText: s })).toBeNull();
  }
  for (const s of ["Attends, comment tu passes de ça à ça ?", "Ne t'arrête pas", "Stop, reprends depuis le début", "Explique les index"]) expect(asksToStop(s)).toBe(false);
});
test("les appels récités sont retirés du texte, le reste est intact", () => {
  expect(stripPhantomCalls("Presque instantané.\n\n*calls write_text*\n\nSans index, c'est long.")).toBe("Presque instantané.\n\nSans index, c'est long.");
  expect(stripPhantomCalls("A *calls draw_diagram* B")).toBe("A B");
  expect(stripPhantomCalls("Puis [write_step(id=\"s1\", number=1)] ensuite")).toBe("Puis ensuite");
  for (const t of ["2 * x * 3 ", "la fonction write_file existe", "Bon"]) expect(stripPhantomCalls(t)).toBe(t);
});
test("un tour qui écrit sans parler est relancé si le prof reste muet", () => {
  expect(turn({ turnText: "", realCalls: 1 })).toBe(CONTINUE_PROMPT);
  expect(turn({ turnText: "", realCalls: 0 })).toBeNull();
});
test("un appel récité en français, sans nom d'outil exact (vu en vrai), est reconnu aussi", () => {
  const text = "Tu veux l'écrire pour ta table ? *Appel thinker pour générer la commande*";
  expect(phantomCalls(text)).toBe(1);
  expect(stripPhantomCalls(text)).toBe("Tu veux l'écrire pour ta table ?");
  expect(phantomCalls("On calcule 2 * a puis b * 3, et on appelle ça le produit")).toBe(0);
});
