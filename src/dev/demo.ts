import type { BoardCommand } from "../board/types.ts";

/** L'exercice de la maquette, pour tester le tableau sans Gemini (?demo). */
export const DEMO_COMMANDS: BoardCommand[] = [
  { type: "write_text", id: "enonce", text: "Résoudre dans ℝ : 2x² − 8x + 6 = 0", style: "title" },
  { type: "write_step", id: "step-1", number: 1, text: "a = 2    b = −8    c = 6" },
  { type: "write_step", id: "step-2", number: 2, text: "Δ = $b^2 - 4ac = 64 - 48 = 16$" },
  { type: "write_text", id: "key-1", text: "Δ > 0 ⇒ 2 solutions", style: "keyword" },
  { type: "write_formula", id: "formula-1", latex: "x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}" },
  { type: "write_step", id: "step-3", number: 3, text: "x₁ = (8 − 4) / 4 = 1    x₂ = (8 + 4) / 4 = 3" },
  { type: "draw_diagram", id: "graph-1", direction: "TD", nodes: [{ id: "e", label: "2x² − 8x + 6 = 0", shape: "round" }, { id: "d", label: "Δ = 16", shape: "diamond" }, { id: "x1", label: "x₁ = 1", shape: "box" }, { id: "x2", label: "x₂ = 3", shape: "box" }], edges: [{ from: "e", to: "d" }, { from: "d", to: "x1" }, { from: "d", to: "x2" }] },
  { type: "highlight", targetId: "step-2", kind: "circle", note: "b² = 64 et 4ac = 4 × 2 × 6 = 48" },
];
