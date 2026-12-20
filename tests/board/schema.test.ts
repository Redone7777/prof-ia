import { expect, test } from "vitest";
import { toMermaid } from "../../src/board/schema.ts";

test("schéma → Mermaid toujours valide : étiquettes entre guillemets, formes, flèches étiquetées", () => {
  const m = toMermaid({
    type: "draw_diagram", id: "petri", direction: "LR",
    nodes: [
      { id: "p1", label: "P1 ●", shape: "circle" },
      { id: "t", label: "T", shape: "box" },
      { id: "p2", label: "P2", shape: "circle" },
    ],
    edges: [{ from: "p1", to: "t" }, { from: "t", to: "p2", label: "tir" }],
  });
  expect(m).toBe([
    "flowchart LR",
    '  n0(("P1 ●"))',
    '  n1["T"]',
    '  n2(("P2"))',
    "  n0 --> n1",
    '  n1 -->|"tir"| n2',
  ].join("\n"));
});
test("les caractères qui cassent Mermaid sont neutralisés", () => {
  const m = toMermaid({
    type: "draw_diagram", id: "g", direction: "TD",
    nodes: [
      { id: "end", label: 'Pseudo-vivant (L1) "x" <a> #2', shape: "round" },
      { id: "b", label: "ligne 1\nligne 2", shape: "diamond" },
      { id: "c", label: "final", shape: "double_circle" },
    ],
    edges: [],
  });
  expect(m).toContain('n0("Pseudo-vivant (L1) #quot;x#quot; #lt;a#gt; #35;2")');
  expect(m).toContain('n1{"ligne 1<br>ligne 2"}');
  expect(m).toContain('n2((("final")))');
  expect(m).not.toMatch(/\bend\b/);
});
test("le TeX des étiquettes est écrit en symboles", () => {
  const m = toMermaid({ type: "draw_diagram", id: "g", direction: "LR", nodes: [{ id: "a", label: "$\\Box p$", shape: "box" }], edges: [] });
  expect(m).toContain('n0["□ p"]');
});
test("boucle d'un nœud sur lui-même (non dessinée par Mermaid) : notée dans l'étiquette du nœud", () => {
  const m = toMermaid({ type: "draw_diagram", id: "a", direction: "LR",
    nodes: [{ id: "q0", label: "q0", shape: "circle" }, { id: "q1", label: "q1", shape: "circle" }],
    edges: [{ from: "q0", to: "q1", label: "a" }, { from: "q1", to: "q1", label: "b" }, { from: "q1", to: "q1" }] });
  expect(m).toContain('n1(("q1 ⟲ b ⟲"))');
  expect(m).not.toMatch(/n1 --> n1|n1 -->\|"b"\| n1/);
});
test("les sosies de symboles s'appliquent aussi aux étiquettes de schéma", () => {
  const m = toMermaid({ type: "draw_diagram", id: "a", direction: "LR", nodes: [{ id: "a", label: "x ≠ ∞", shape: "box" }], edges: [] });
  expect(m).toContain('n0["x ≭ ꝏ"]');
});
