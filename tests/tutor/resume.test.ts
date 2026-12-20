import { expect, test } from "vitest";
import { buildResumeContext } from "../../src/tutor/resume.ts";

test("reprise : rien à reprendre → null", () => {
  expect(buildResumeContext([], [])).toBeNull();
});
test("reprise : la conversation et le tableau sont transmis, avec la consigne de ne pas répondre", () => {
  const ctx = buildResumeContext(
    [{ role: "user", text: "C'est quoi LTL ?" }, { role: "prof", text: "La logique temporelle linéaire…" }],
    ["title : titre : LTL", "step-1 : étape 1 : t₀ → t₁"],
  )!;
  expect(ctx).toContain("Élève : C'est quoi LTL ?");
  expect(ctx).toContain("Prof : La logique temporelle linéaire…");
  expect(ctx).toContain("step-1 : étape 1 : t₀ → t₁");
  expect(ctx).toMatch(/ne réponds pas/i);
  expect(ctx).toMatch(/n'efface/i);
});
test("reprise : seuls les derniers échanges sont gardés si la conversation est longue", () => {
  const msgs = Array.from({ length: 100 }, (_, i) => ({ role: "user" as const, text: `message ${i} ` + "x".repeat(200) }));
  const ctx = buildResumeContext(msgs, [])!;
  expect(ctx).toContain("message 99");
  expect(ctx).not.toContain("message 0 ");
  expect(ctx.length).toBeLessThan(8000);
});
test("reprise : une photo envoyée est signalée dans l'historique", () => {
  const ctx = buildResumeContext([{ role: "user", text: "", image: "data:image/jpeg;base64,AAA" }, { role: "user", text: "Résous-le", image: "data:x" }], [])!;
  expect(ctx).toContain("Élève : (photo envoyée)");
  expect(ctx).toContain("Élève : (photo envoyée) Résous-le");
});
