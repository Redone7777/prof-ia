import { expect, test } from "vitest";
import { fixStrayTex, boardGlyphs, stepText } from "../../src/board/strayTex.ts";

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
  expect(toHandwritten("Aire $\\frac{a}{b}$")).toBe("Aire a/b");
});
test("un exposant non convertible garde la formule TeX", () => {
  expect(toHandwritten("$e^{i\\pi}$")).toBe("$e^{i\\pi}$");
});
test("symboles LTL et courants écrits à la main (dont \\diamondsuit vu en vrai)", () => {
  expect(toHandwritten("$\\diamondsuit p$ : $p$ vrai un jour (futur)")).toBe("◇ p : p vrai un jour (futur)");
  expect(toHandwritten("$p \\mathcal{U} q$")).toBe("p U q");
  expect(toHandwritten("$\\bigwedge_i p_i \\Longrightarrow q$")).toBe("⋀ᵢ pᵢ ⟹ q");
  expect(toHandwritten("$a \\cong b, x \\mapsto y, \\langle s \\rangle, \\bullet$")).toBe("a ≅ b, x ↦ y, ⟨ s ⟩, •");
});
test("sosies des symboles que la police du tableau dessine mal (∞ → °, ≠ → tiret, √ → Ã…)", () => {
  expect(boardGlyphs("x ≠ 0, ∞, √2, ∫ f, a ↔ b")).toBe("x ≭ 0, ꝏ, ⎷2, ʃ f, a ⟷ b");
  expect(boardGlyphs("x → +∞ ⇔ ok")).toBe("x → +ꝏ ⇔ ok");
});

test("maths courantes écrites à la main, comme au tableau : accolades d'ensemble, fractions, racines", () => {
  expect(toHandwritten("$A \\cap B = \\{(3,4), (4,3)\\}$, soit $2$ issues")).toBe("A ∩ B = {(3,4), (4,3)}, soit 2 issues"); // vu en vrai
  expect(toHandwritten("$P(A \\mid B) = \\frac{2}{11} \\approx 18{,}2\\%$")).toBe("P(A ∣ B) = 2/11 ≈ 18,2%");
  expect(toHandwritten("$x = \\frac{-b + 1}{2a}$")).toBe("x = (-b + 1)/(2a)");
  expect(toHandwritten("$\\dfrac{\\frac{1}{2}}{3}$")).toBe("(1/2)/3");
  expect(toHandwritten("$\\sqrt{2}$ et $\\sqrt{b^2 - 4ac}$")).toBe("√2 et √(b² - 4ac)");
  expect(toHandwritten("$x = \\frac{-b + \\sqrt{\\Delta}}{2a}$, $\\frac{\\pi}{2}$")).toBe("x = (-b + √Δ)/(2a), π/2");
  expect(toHandwritten("$\\left( a + b \\right)^2 \\quad$ fin")).toBe("( a + b )² fin");
});
test("log, ln, sin, lim… s'écrivent à la main au lieu de faire passer toute l'étape en formule", () => {
  expect(stepText("2.4 : $\\text{R} = \\text{D} / \\text{Q}$ avec $Q = \\log_2(V)$")).toBe("2.4 : R = D / Q avec Q = log₂(V)");
  expect(stepText("$\\ln(x) + \\exp(1)$")).toBe("ln(x) + exp(1)");
  expect(stepText("$\\sin^2 x + \\cos^2 x = 1$")).toBe("sin² x + cos² x = 1");
  expect(stepText("$\\max(a, b)$ et $\\lim f$")).toBe("max(a, b) et lim f");
});
