import { expect, test } from "vitest";
import { checkCommand } from "../../src/tutor/toolGate.ts";

const known = new Set(["step-1"]);

test("highlight vers un élément connu → accepté", () => {
  expect(checkCommand({ type: "highlight", targetId: "step-1", kind: "circle" }, known)).toBeNull();
});
test("highlight vers un élément inconnu → erreur qui liste les ids", () => {
  const err = checkCommand({ type: "highlight", targetId: "step-9", kind: "circle" }, known);
  expect(err).toContain("step-9");
  expect(err).toContain("step-1");
});
test("formule TeX invalide → erreur", () => {
  expect(checkCommand({ type: "write_formula", id: "f", latex: "\\frac{" }, known)).toMatch(/TeX/);
});
test("étape avec TeX invalide → erreur", () => {
  expect(checkCommand({ type: "write_step", id: "s", number: 1, text: "Δ = $\\frac{$" }, known)).toMatch(/TeX/);
});
test("étape texte simple → acceptée", () => {
  expect(checkCommand({ type: "write_step", id: "s", number: 1, text: "a = 2" }, known)).toBeNull();
});
