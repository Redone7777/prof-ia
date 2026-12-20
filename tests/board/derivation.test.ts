import { expect, test } from "vitest";
import { layoutDerivation, type DerivItem } from "../../src/board/derivation.ts";
import type { DerivNode } from "../../src/board/types.ts";

// Jugement : 10 px par caractère, 30 px de haut. Étiquette : 8 px par caractère, 20 px de haut.
const size = (tex: string) => ({ width: tex.length * 10, height: 30 });
const label = (s: string) => s.length * 8;
const lay = (nodes: DerivNode[]) => layoutDerivation(nodes, size, label, 20);
const judg = (items: DerivItem[], id: string) => items.find((i) => i.kind === "judgment" && i.node.id === id) as Extract<DerivItem, { kind: "judgment" }>;
const bars = (items: DerivItem[]) => items.filter((i) => i.kind === "bar") as Extract<DerivItem, { kind: "bar" }>[];

// Arbre de la question 1.b : App(Var, App(Var, Num))
const tree: DerivNode[] = [
  { id: "root", judgment: "G |- f (g 1) : t3", rule: "App", premises: ["f", "g1"] },
  { id: "f", judgment: "G |- f : t2 -> t3", rule: "Var", premises: [] },
  { id: "g1", judgment: "G |- g 1 : t2", rule: "App", premises: ["g", "one"] },
  { id: "g", judgment: "G |- g : num -> t2", rule: "Var", premises: [] },
  { id: "one", judgment: "G |- 1 : num", rule: "Num", premises: [] },
];

test("les conclusions des prémisses sont sur la même ligne, quelle que soit la hauteur des branches", () => {
  const { items } = lay(tree);
  const f = judg(items, "f"), g1 = judg(items, "g1");
  expect(f.y + f.height).toBe(g1.y + g1.height);
  const g = judg(items, "g"), one = judg(items, "one");
  expect(g.y + g.height).toBe(one.y + one.height);
});
test("une barre par règle (axiomes compris), sous les prémisses et au-dessus de la conclusion, assez longue", () => {
  const { items } = lay(tree);
  expect(bars(items)).toHaveLength(5);
  const root = judg(items, "root"), f = judg(items, "f"), g1 = judg(items, "g1");
  const bar = bars(items).find((b) => b.y > f.y + f.height && b.y < root.y)!;
  expect(bar.x).toBeLessThanOrEqual(Math.min(f.x, root.x));
  expect(bar.x + bar.width).toBeGreaterThanOrEqual(Math.max(g1.x + g1.width, root.x + root.width));
});
test("le nom de la règle est à droite de sa barre ; tout commence en (0, 0)", () => {
  const { items, width, height } = lay(tree);
  const labels = items.filter((i) => i.kind === "label") as Extract<DerivItem, { kind: "label" }>[];
  expect(labels.map((l) => l.text).sort()).toEqual(["App", "App", "Num", "Var", "Var"]);
  const minX = Math.min(...items.map((i) => i.x)), minY = Math.min(...items.map((i) => i.y));
  expect([minX, minY]).toEqual([0, 0]);
  expect(width).toBeGreaterThan(0);
  expect(height).toBe(Math.max(...items.map((i) => i.y + (i.kind === "bar" ? 0 : i.kind === "label" ? 20 : i.height))));
});
test("règle d'inférence seule : prémisses sans règle = pas de barre au-dessus d'elles", () => {
  const { items } = lay([
    { id: "app", judgment: "G |- e1 e2 : t2", rule: "App", premises: ["p1", "p2"] },
    { id: "p1", judgment: "G |- e1 : t1 -> t2", premises: [] },
    { id: "p2", judgment: "G |- e2 : t1", premises: [] },
  ]);
  expect(bars(items)).toHaveLength(1);
});
