import { expect, test } from "vitest";
import { renderCommand, renderHighlight, splitTex } from "../../src/board/render.ts";

const ctx = { measure: (s: string, size: number) => s.length * size * 0.5, columnWidth: 560, parseMermaid: async () => ({ elements: [] }) };

test("write_step : texte coupé à la largeur de colonne", async () => {
  const r = await renderCommand({ type: "write_step", id: "s", number: 1, text: "mot ".repeat(80) }, ctx);
  expect(r.size.width).toBeLessThanOrEqual(560);
  expect(r.size.height).toBeGreaterThan(28 * 3);
});
test("write_step avec TeX → image SVG", async () => {
  const r = await renderCommand({ type: "write_step", id: "s", number: 2, text: "Δ = $b^2 - 4ac$" }, ctx);
  expect(r.files).toHaveLength(1);
  expect(r.elements.some((e) => e.type === "image")).toBe(true);
});
test("write_formula → une image et son fichier", async () => {
  const r = await renderCommand({ type: "write_formula", id: "f", latex: "x^2" }, ctx);
  expect(r.files[0].mimeType).toBe("image/svg+xml");
  expect(r.elements).toHaveLength(1);
});
test("draw_diagram réduit un schéma trop large à la colonne", async () => {
  const wide = { ...ctx, parseMermaid: async () => ({ elements: [
    { type: "rectangle", x: 100, y: 50, width: 400, height: 60 },
    { type: "rectangle", x: 900, y: 50, width: 320, height: 60 },
  ] as any[] }) };
  const r = await renderCommand({ type: "draw_diagram", id: "g", mermaid: "graph LR; A-->B" }, wide);
  expect(r.size.width).toBeLessThanOrEqual(560);
  expect(Math.min(...r.elements.map((e: any) => e.x))).toBe(0);
});
test("splitTex sépare texte et maths", () => {
  expect(splitTex("a $x$ b")).toEqual("\\text{a }x\\text{ b}");
  expect(splitTex("rien")).toBeNull();
});
test("renderHighlight circle englobe la cible", () => {
  const [e] = renderHighlight("circle", { x: 100, y: 100, width: 200, height: 40 }) as any[];
  expect(e.type).toBe("ellipse");
  expect(e.x).toBeLessThan(100);
  expect(e.x + e.width).toBeGreaterThan(300);
});
test("renderHighlight underline passe sous la cible", () => {
  const [e] = renderHighlight("underline", { x: 100, y: 100, width: 200, height: 40 }) as any[];
  expect(e.y).toBeGreaterThan(140);
});

test("une étape avec un long TeX est réduite à la largeur de colonne", async () => {
  const r = await renderCommand({ type: "write_step", id: "s", number: 3, text: "Les solutions sont $x_1 = \\frac{8-4}{4} = 1$ et $x_2 = \\frac{8+4}{4} = 3$ donc $S = \\{1; 3\\}$" }, ctx);
  expect(r.size.width).toBeLessThanOrEqual(560);
  const img = r.elements.find((e: any) => e.type === "image") as any;
  expect(img.x + img.width).toBeLessThanOrEqual(560);
});
test("une formule plus large que la colonne est réduite", async () => {
  const r = await renderCommand({ type: "write_formula", id: "f", latex: "a+b+c+d+e+f+g+h+i+j+k+l+m+n+o+p+q+r+s+t+u+v+w+x+y+z+a+b+c+d+e+f+g+h" }, ctx);
  expect(r.size.width).toBeLessThanOrEqual(560);
  expect((r.elements[0] as any).width).toBeLessThanOrEqual(560);
});
test("une formule garde la taille naturelle de son SVG (pour l'écrire progressivement)", async () => {
  const r = await renderCommand({ type: "write_formula", id: "f", latex: "x^2" }, ctx);
  const img = r.elements.find((e: any) => e.type === "image") as any;
  expect(img.customData.natural[0]).toBeGreaterThanOrEqual(img.width);
  expect(img.customData.natural[1]).toBeGreaterThanOrEqual(img.height);
});
