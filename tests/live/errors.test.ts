import { expect, test } from "vitest";
import { friendlyError } from "../../src/live/errors.ts";

test("quota épuisé → message clair en français", () => {
  const raw = "Live connection closed before setup completed (code 1011): You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai.google.dev/gemini-api/docs/rate-limits";
  const m = friendlyError(raw);
  expect(m).toMatch(/^Quota Gemini épuisé/);
  expect(m).toMatch(/Clés API/);
  expect(m).not.toMatch(/http/);
});
test("RESOURCE_EXHAUSTED / 429 → quota", () => {
  expect(friendlyError("RESOURCE_EXHAUSTED")).toMatch(/^Quota Gemini épuisé/);
  expect(friendlyError("HTTP 429 Too Many Requests")).toMatch(/^Quota Gemini épuisé/);
});
test("clé refusée → message clair", () => {
  expect(friendlyError("API key not valid. Please pass a valid API key.")).toMatch(/^Clé Gemini refusée/);
});
test("les autres messages sont gardés, sans lien coupé", () => {
  expect(friendlyError("GEMINI_API_KEY manquante")).toBe("GEMINI_API_KEY manquante");
  expect(friendlyError("Erreur X. Voir : https://exemple.org/doc")).toBe("Erreur X.");
});
test("crédits prépayés épuisés → message clair avec où recharger", () => {
  const m = friendlyError("Live connection closed before setup completed (code 1011): Your prepayment credits are depleted. Please go to AI Studio at https://aistudio.google.com/projects to manage your project");
  expect(m).toMatch(/^Crédits Gemini épuisés/);
  expect(m).toContain("aistudio.google.com/projects");
});

import { keySwitchFor, MAX_KEY_SWITCHES } from "../../src/live/errors.ts";
test("changement de clé automatique : seulement pour une erreur de clé, avec une clé connue, et un nombre d'essais limité", () => {
  expect(keySwitchFor("Your prepayment credits are depleted", "env-0", 0)).toBe("credits");
  expect(keySwitchFor("Session terminée", "env-0", 0)).toBeNull();
  expect(keySwitchFor("You exceeded your current quota", undefined, 0)).toBeNull();
  expect(keySwitchFor("You exceeded your current quota", "env-0", MAX_KEY_SWITCHES)).toBeNull();
});
test("les messages de clé renvoient vers le bouton Clés API", () => {
  expect(friendlyError("Your prepayment credits are depleted")).toMatch(/Clés API/);
  expect(friendlyError("API key not valid")).toMatch(/Clés API/);
});
