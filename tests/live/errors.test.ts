import { expect, test } from "vitest";
import { friendlyError } from "../../src/live/errors.ts";

test("quota épuisé → message clair en français", () => {
  const raw = "Live connection closed before setup completed (code 1011): You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://ai.google.dev/gemini-api/docs/rate-limits";
  const m = friendlyError(raw);
  expect(m).toMatch(/^Quota Gemini épuisé/);
  expect(m).toMatch(/facturation/);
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
