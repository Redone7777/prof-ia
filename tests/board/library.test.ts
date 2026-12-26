import { expect, test } from "vitest";
import { figure, libraryItems } from "../../src/board/library.ts";

test("les trois bibliothèques (interface, formulaires, personnages) sont proposées dans le bouton Bibliothèque", () => {
  const items = libraryItems();
  expect(items).toHaveLength(69 + 26 + 9);
  for (const it of items) {
    expect(it.id).toBeTruthy();
    expect(it.status).toBe("published");
    expect(it.elements.length).toBeGreaterThan(0);
  }
  expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
});

test("personnage : à la taille et à l'encre demandées, prêt à être dessiné", () => {
  const els = figure("person", { x: 100, y: 50, height: 80 }, "#1971c2");
  expect(els.map((e) => e.type).sort()).toEqual(["ellipse", "line", "line", "line", "line", "line"]);
  const top = Math.min(...els.map((e) => e.y));
  const bottom = Math.max(...els.map((e) => (e.points ? Math.max(...e.points.map((p: number[]) => e.y + p[1])) : e.y + e.height)));
  expect(top).toBeCloseTo(50, 0);
  expect(bottom - top).toBeCloseTo(80, 0);
  expect(Math.min(...els.map((e) => e.x))).toBeGreaterThanOrEqual(100 - 0.5);
  for (const e of els) expect(e.strokeColor).toBe("#1971c2");
  for (const e of els.filter((x) => x.type === "line")) expect(e.points.length).toBeGreaterThanOrEqual(2);
  expect(els.every((e) => !("id" in e) && !("seed" in e))).toBe(true); // ids et graines refaits à la conversion
});

test("trois personnages au choix : bonhomme, femme, homme", () => {
  for (const kind of ["person", "woman", "man"] as const) expect(figure(kind, { x: 0, y: 0, height: 60 }, "#000").length).toBeGreaterThan(3);
});
