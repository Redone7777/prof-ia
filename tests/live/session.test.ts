import { expect, test } from "vitest";
import { mapServerMessage } from "../../src/live/session.ts";

test("mapServerMessage : audio + transcription dans le même message", () => {
  const evts = mapServerMessage({ serverContent: { modelTurn: { parts: [{ inlineData: { data: "AAA" } }, { inlineData: { data: "BBB" } }] }, outputTranscription: { text: "Bonjour" } } } as any);
  expect(evts).toEqual([{ type: "audio", data: "AAA" }, { type: "audio", data: "BBB" }, { type: "outputTranscript", text: "Bonjour" }]);
});
test("mapServerMessage : interruption", () => {
  expect(mapServerMessage({ serverContent: { interrupted: true } } as any)).toEqual([{ type: "interrupted" }]);
});
test("mapServerMessage : appels d'outils", () => {
  expect(mapServerMessage({ toolCall: { functionCalls: [{ id: "1", name: "write_step", args: { id: "s" } }] } } as any))
    .toEqual([{ type: "toolCall", calls: [{ id: "1", name: "write_step", args: { id: "s" } }] }]);
});
test("mapServerMessage : transcription de l'élève et fin de tour", () => {
  expect(mapServerMessage({ serverContent: { inputTranscription: { text: "Salut" }, turnComplete: true } } as any))
    .toEqual([{ type: "inputTranscript", text: "Salut" }, { type: "turnComplete" }]);
});
test("mapServerMessage : goAway → fermeture annoncée", () => {
  expect(mapServerMessage({ goAway: { timeLeft: "5s" } } as any)).toEqual([{ type: "closed", reason: "Session bientôt terminée par le serveur" }]);
});
test("mapServerMessage : message vide → aucun événement", () => {
  expect(mapServerMessage({ setupComplete: {} } as any)).toEqual([]);
});
