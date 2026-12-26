import { expect, test } from "vitest";
import { initialTranscript, transcriptReducer as reduce, type TranscriptAction } from "../../src/tutor/transcript.ts";

const run = (...actions: TranscriptAction[]) => actions.reduce(reduce, initialTranscript).messages;

test("les morceaux du même rôle sont fusionnés", () => {
  expect(run({ type: "chunk", role: "prof", text: "Bon" }, { type: "chunk", role: "prof", text: "jour" }))
    .toEqual([{ role: "prof", text: "Bonjour" }]);
});
test("un changement de rôle ouvre un nouveau message", () => {
  expect(run({ type: "chunk", role: "user", text: "Salut" }, { type: "chunk", role: "prof", text: "Bonjour" })).toHaveLength(2);
});
test("une fin de tour sépare deux réponses du prof", () => {
  expect(run({ type: "chunk", role: "prof", text: "A" }, { type: "turnEnd" }, { type: "chunk", role: "prof", text: "B" })).toHaveLength(2);
});
test("un texte envoyé pendant que le prof parle est marqué interruption", () => {
  const ms = run({ type: "chunk", role: "prof", text: "Donc" }, { type: "sent", text: "Attends", whileSpeaking: true }, { type: "interrupted" });
  expect(ms[1]).toEqual({ role: "user", text: "Attends", interrupted: true });
});
test("après une interruption par texte, la question vocale suivante n'est pas marquée", () => {
  const ms = run(
    { type: "sent", text: "Attends", whileSpeaking: true }, { type: "interrupted" },
    { type: "chunk", role: "prof", text: "Oui" }, { type: "turnEnd" },
    { type: "chunk", role: "user", text: "Merci" },
  );
  expect(ms[2].interrupted).toBeUndefined();
});
test("une interruption vocale marque le message vocal suivant", () => {
  const ms = run({ type: "chunk", role: "prof", text: "Donc" }, { type: "interrupted" }, { type: "chunk", role: "user", text: "Attends" });
  expect(ms[1]).toEqual({ role: "user", text: "Attends", interrupted: true });
});
test("un texte envoyé quand le prof se tait n'est pas une interruption", () => {
  expect(run({ type: "sent", text: "Question", whileSpeaking: false })[0].interrupted).toBeUndefined();
});
test("le début d'un message est débarrassé des espaces", () => {
  expect(run({ type: "chunk", role: "prof", text: "  Bonjour" })[0].text).toBe("Bonjour");
});
test("load : rouvrir une séance remplace la conversation affichée", () => {
  let s = reduce(initialTranscript, { type: "sent", text: "ancienne", whileSpeaking: false });
  s = reduce(s, { type: "load", messages: [{ role: "user", text: "q" }, { role: "prof", text: "r" }] });
  expect(s.messages).toEqual([{ role: "user", text: "q" }, { role: "prof", text: "r" }]);
  s = reduce(s, { type: "chunk", role: "prof", text: " suite" });
  expect(s.messages).toHaveLength(3);
});
test("un message envoyé avec une image garde sa vignette, même sans texte", () => {
  const [m] = run({ type: "sent", text: "Résous l'exercice 2", image: "data:image/jpeg;base64,AAA", whileSpeaking: false });
  expect(m).toEqual({ role: "user", text: "Résous l'exercice 2", image: "data:image/jpeg;base64,AAA" });
  expect(run({ type: "sent", text: "", image: "data:image/jpeg;base64,BBB", whileSpeaking: false })[0].image).toBe("data:image/jpeg;base64,BBB");
});
test("un appel d'outil récité par le prof, même coupé en morceaux, n'apparaît ni en direct ni à la réouverture", () => {
  expect(run({ type: "chunk", role: "prof", text: "Long. *calls wri" }, { type: "chunk", role: "prof", text: "te_step* Avec" }, { type: "chunk", role: "prof", text: " un index" }))
    .toEqual([{ role: "prof", text: "Long. Avec un index" }]);
  expect(run({ type: "load", messages: [{ role: "prof", text: "Long. *calls write_step* Avec" }] })).toEqual([{ role: "prof", text: "Long. Avec" }]);
});
test("un appel récité dès le premier morceau du message est retiré aussi", () => {
  expect(run({ type: "chunk", role: "prof", text: "Long. *calls write_step* Avec" }, { type: "turnEnd" })).toEqual([{ role: "prof", text: "Long. Avec" }]);
});
test("l'espace entre deux temps ne crée pas de message vide", () => {
  expect(run({ type: "chunk", role: "prof", text: " " })).toEqual([]);
  expect(run({ type: "chunk", role: "prof", text: "A." }, { type: "chunk", role: "prof", text: " " }, { type: "chunk", role: "prof", text: "B." })).toEqual([{ role: "prof", text: "A. B." }]);
});
test("corriger un message de l'élève le remplace et retire tout ce qui le suivait", () => {
  const before = run(
    { type: "sent", text: "l'instruction for", whileSpeaking: false },
    { type: "chunk", role: "prof", text: "La boucle for…" },
    { type: "turnEnd" },
    { type: "sent", text: "Et en Python ?", whileSpeaking: false },
  );
  const state = { ...initialTranscript, messages: before };
  expect(reduce(state, { type: "edited", index: 0, text: "les sémaphores" }).messages).toEqual([{ role: "user", text: "les sémaphores" }]);
});
test("après une correction, la réponse du prof s'écrit dans un nouveau message", () => {
  const messages = run(
    { type: "sent", text: "a", whileSpeaking: false },
    { type: "chunk", role: "prof", text: "réponse" },
    { type: "edited", index: 0, text: "b" },
    { type: "chunk", role: "prof", text: "nouvelle réponse" },
  );
  expect(messages).toEqual([{ role: "user", text: "b" }, { role: "prof", text: "nouvelle réponse" }]);
});
