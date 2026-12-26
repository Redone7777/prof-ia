import { expect, test } from "vitest";
import { describeClaude } from "../../src/keys/claude.ts";

test("Claude connecté : son abonnement est affiché", () => {
  expect(describeClaude({ status: "connected", plan: "pro" })).toEqual({ label: "Connecté", tone: "ok", detail: "Abonnement Pro" });
  expect(describeClaude({ status: "connected" }).detail).toBe("Prépare les leçons");
});
test("Claude non connecté, en pause ou désactivé : on dit pourquoi et ce qui se passe", () => {
  expect(describeClaude({ status: "absent" })).toMatchObject({ label: "Non connecté", tone: "off" });
  expect(describeClaude({ status: "absent" }).detail).toMatch(/claude/);
  const paused = describeClaude({ status: "paused", retryAt: new Date(2026, 11, 26, 18, 5).getTime() });
  expect(paused).toMatchObject({ label: "En pause", tone: "warn" });
  expect(paused.detail).toMatch(/Gemini[^·]*· réessai à 18:05/);
  expect(describeClaude({ status: "off" })).toMatchObject({ label: "Désactivé", tone: "off" });
});
