import { expect, test } from "vitest";
import { fixStrayTex } from "../../src/board/strayTex.ts";

test("TeX écrit sans $ : converti en symboles manuscrits", () => {
  expect(fixStrayTex("Temps linéaire : t_0 \\rightarrow t_1 \\rightarrow t_2 \\rightarrow \\dots"))
    .toBe("Temps linéaire : t₀ → t₁ → t₂ → …");
  expect(fixStrayTex("Opérateurs : \\Box (Toujours), \\Diamond (Finalement), X (Next)"))
    .toBe("Opérateurs : □ (Toujours), ◇ (Finalement), X (Next)");
});
test("logique, ensembles, puissances et indices entre accolades", () => {
  expect(fixStrayTex("\\forall x \\in E, x^2 \\geq 0 \\land a_{12} \\neq \\emptyset")).toBe("∀ x ∈ E, x² ≥ 0 ∧ a₁₂ ≠ ∅");
  expect(fixStrayTex("p \\Rightarrow \\neg q, \\alpha \\leq \\beta")).toBe("p ⇒ ¬ q, α ≤ β");
});
test("les parties entre $…$ ne sont pas touchées", () => {
  expect(fixStrayTex("On a $\\frac{a}{b}$ et a \\to b")).toBe("On a $\\frac{a}{b}$ et a → b");
});
test("une commande inconnue hors $ devient une formule", () => {
  expect(fixStrayTex("Somme : \\sum_{i=1}^n i")).toBe("Somme : $\\sum_{i=1}^n$ i");
});
test("un texte sans TeX reste identique", () => {
  expect(fixStrayTex("x (Next) : l'instant suivant")).toBe("x (Next) : l'instant suivant");
});
import { toHandwritten } from "../../src/board/strayTex.ts";
test("titre ou note : même les maths entre $ simples sont écrites à la main", () => {
  expect(toHandwritten("Résoudre $x^2 - 5x + 6 = 0$")).toBe("Résoudre x² - 5x + 6 = 0");
  expect(toHandwritten("LTL : \\Box p \\to \\Diamond q")).toBe("LTL : □ p → ◇ q");
  expect(toHandwritten("Aire $\\frac{a}{b}$")).toBe("Aire $\\frac{a}{b}$");
});
test("un exposant non convertible garde la formule TeX", () => {
  expect(toHandwritten("$e^{i\\pi}$")).toBe("$e^{i\\pi}$");
});
