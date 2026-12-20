import { boardGlyphs, stepText } from "./strayTex.ts";
import type { BoardCommand, DiagramShape } from "./types.ts";

type Diagram = Extract<BoardCommand, { type: "draw_diagram" }>;

/** Forme Mermaid de chaque type de nœud : [ouverture, fermeture]. */
const SHAPE: Record<DiagramShape, [string, string]> = {
  box: ["[", "]"],
  round: ["(", ")"],
  circle: ["((", "))"],
  double_circle: ["(((", ")))"],
  diamond: ["{", "}"],
};

/** Étiquette entre guillemets, sans caractère qui casse la syntaxe Mermaid. */
function label(text: string): string {
  const safe = boardGlyphs(stepText(text))
    .replace(/#/g, "#35;")
    .replace(/"/g, "#quot;")
    .replace(/</g, "#lt;")
    .replace(/>/g, "#gt;")
    .replace(/\r?\n/g, "<br>");
  return `"${safe}"`;
}

/**
 * Traduit un schéma décrit en données (nœuds, flèches) en Mermaid toujours valide : le modèle
 * n'écrit jamais de Mermaid lui-même (une parenthèse dans une étiquette suffisait à tout casser).
 */
export function toMermaid(d: Diagram): string {
  const ref = new Map(d.nodes.map((n, i) => [n.id, `n${i}`]));
  const lines = [`flowchart ${d.direction}`];
  // Mermaid ne dessine pas les boucles d'un nœud sur lui-même : on les note dans son étiquette.
  const loops = new Map<string, string[]>();
  for (const e of d.edges) if (e.from === e.to) loops.set(e.from, [...(loops.get(e.from) ?? []), e.label ? `⟲ ${e.label}` : "⟲"]);
  for (const n of d.nodes) {
    const [open, close] = SHAPE[n.shape];
    const text = [n.label, ...(loops.get(n.id) ?? [])].join(" ");
    lines.push(`  ${ref.get(n.id)}${open}${label(text)}${close}`);
  }
  for (const e of d.edges) {
    if (e.from === e.to) continue;
    lines.push(`  ${ref.get(e.from)} -->${e.label ? `|${label(e.label)}|` : ""} ${ref.get(e.to)}`);
  }
  return lines.join("\n");
}
