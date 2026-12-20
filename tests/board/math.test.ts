import { expect, test } from "vitest";
import { texToSvg } from "../../src/board/math.ts";

test("texToSvg renvoie un SVG dimensionné en px", () => {
  const r = texToSvg("\\frac{-b \\pm \\sqrt{\\Delta}}{2a}");
  expect(r.svg.startsWith("<svg")).toBe(true);
  expect(r.width).toBeGreaterThan(0);
  expect(r.height).toBeGreaterThan(0);
  expect(r.svg).toContain(`width="${r.width}px"`);
});
test("texToSvg lève sur TeX invalide", () => {
  expect(() => texToSvg("\\frac{")).toThrow();
});
test("les accents français dans \\text{} sont composés par MathJax (pas de glyphe inconnu)", () => {
  const r = texToSvg("\\text{Opérateurs à vérifier}");
  expect(r.svg).not.toContain("<text");
});
