import { expect, test } from "vitest";
import { layoutTree, type TreeItem } from "../../src/board/tree.ts";
import type { TreeNode } from "../../src/board/types.ts";

const width = (s: string) => s.length * 10;
const lay = (nodes: TreeNode[]) => layoutTree(nodes, width, 24);
const label = (items: TreeItem[], id: string) => items.find((i) => i.kind === "label" && i.node.id === id) as Extract<TreeItem, { kind: "label" }>;
const center = (l: { x: number; width: number }) => l.x + l.width / 2;

const ast: TreeNode[] = [
  { id: "e", label: "e", children: ["let", "x", "eq", "v", "in", "body"] },
  { id: "let", label: "let", children: [] }, { id: "x", label: "x", children: [] }, { id: "eq", label: "=", children: [] },
  { id: "v", label: '"hello"', children: [] }, { id: "in", label: "in", children: [] },
  { id: "body", label: "x ^ x", children: ["b1", "op", "b2"] },
  { id: "b1", label: "x", children: [] }, { id: "op", label: "^", children: [] }, { id: "b2", label: "x", children: [] },
];

test("un niveau par profondeur, enfants de gauche à droite sans chevauchement", () => {
  const { items } = lay(ast);
  const kids = ["let", "x", "eq", "v", "in", "body"].map((id) => label(items, id));
  expect(new Set(kids.map((k) => k.y)).size).toBe(1);
  expect(kids[0].y).toBeGreaterThan(label(items, "e").y);
  for (let i = 1; i < kids.length; i++) expect(kids[i].x).toBeGreaterThanOrEqual(kids[i - 1].x + kids[i - 1].width);
  expect(label(items, "op").y).toBeGreaterThan(kids[0].y);
});
test("le parent est centré au-dessus de ses enfants", () => {
  const { items } = lay(ast);
  const b1 = label(items, "b1"), b2 = label(items, "b2");
  expect(center(label(items, "body"))).toBeCloseTo((center(b1) + center(b2)) / 2, 5);
});
test("un trait par lien parent → enfant, du bas du parent au haut de l'enfant ; tout commence en (0, 0)", () => {
  const { items } = lay(ast);
  const edges = items.filter((i) => i.kind === "edge") as Extract<TreeItem, { kind: "edge" }>[];
  expect(edges).toHaveLength(9);
  const e = label(items, "e"), v = label(items, "v");
  expect(edges.some((ed) => Math.abs(ed.x1 - center(e)) < 1e-6 && ed.y1 > e.y && Math.abs(ed.x2 - center(v)) < 1e-6 && ed.y2 < v.y + 1)).toBe(true);
  expect(Math.min(...items.map((i) => (i.kind === "edge" ? Math.min(i.x1, i.x2) : i.x)))).toBe(0);
  expect(Math.min(...items.map((i) => (i.kind === "edge" ? Math.min(i.y1, i.y2) : i.y)))).toBe(0);
});
