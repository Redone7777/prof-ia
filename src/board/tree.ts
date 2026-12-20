import type { TreeNode } from "./types.ts";

/** Espace vertical entre un nœud et ses enfants. */
const LEVEL_GAP = 46;
/** Écart horizontal entre deux sous-arbres voisins. */
const SIB_GAP = 28;
/** Marge entre un trait et l'étiquette qu'il touche. */
const EDGE_MARGIN = 3;

export type TreeItem =
  | { kind: "label"; node: TreeNode; x: number; y: number; width: number }
  | { kind: "edge"; x1: number; y1: number; x2: number; y2: number };

/** La racine : le seul nœud qui n'est l'enfant d'aucun autre. */
export function treeRoot(nodes: TreeNode[]): TreeNode {
  const used = new Set(nodes.flatMap((n) => n.children));
  return nodes.find((n) => !used.has(n.id)) ?? nodes[0];
}

/**
 * Mise en page d'un arbre syntaxique, racine en haut : chaque sous-arbre prend la largeur de ses
 * enfants (ou de son étiquette), le parent est centré au-dessus de ses enfants, un trait par lien.
 */
export function layoutTree(
  nodes: TreeNode[],
  labelWidth: (label: string) => number,
  labelHeight: number,
): { items: TreeItem[]; width: number; height: number } {
  const byId = new Map(nodes.map((n) => [n.id, n]));

  /** Sous-arbre placé à partir de (x, y) : ses éléments, sa largeur et le centre de sa racine. */
  const lay = (node: TreeNode, x: number, y: number): { items: TreeItem[]; width: number; center: number } => {
    const w = labelWidth(node.label);
    const kids = node.children.map((id) => byId.get(id)).filter((k): k is TreeNode => !!k);
    if (kids.length === 0) return { items: [{ kind: "label", node, x, y, width: w }], width: w, center: x + w / 2 };
    // Enfants posés d'abord, puis décalés si l'étiquette du parent est plus large qu'eux.
    const childY = y + labelHeight + LEVEL_GAP;
    let cursor = x;
    const placed = kids.map((k) => {
      const sub = lay(k, cursor, childY);
      cursor += sub.width + SIB_GAP;
      return sub;
    });
    const rowW = cursor - SIB_GAP - x;
    const shift = Math.max(0, (w - rowW) / 2);
    const items: TreeItem[] = [];
    for (const p of placed) for (const it of p.items) items.push(shiftItem(it, shift));
    const centers = placed.map((p) => p.center + shift);
    const center = (centers[0] + centers[centers.length - 1]) / 2;
    items.push({ kind: "label", node, x: center - w / 2, y, width: w });
    for (const c of centers) {
      items.push({ kind: "edge", x1: center, y1: y + labelHeight + EDGE_MARGIN, x2: c, y2: childY - EDGE_MARGIN });
    }
    return { items, width: Math.max(rowW, w), center };
  };

  const { items } = lay(treeRoot(nodes), 0, 0);
  const minX = Math.min(...items.map((i) => (i.kind === "edge" ? Math.min(i.x1, i.x2) : i.x)));
  const moved = items.map((i) => shiftItem(i, -minX));
  const width = Math.max(...moved.map((i) => (i.kind === "edge" ? Math.max(i.x1, i.x2) : i.x + i.width)));
  const height = Math.max(...moved.map((i) => (i.kind === "edge" ? Math.max(i.y1, i.y2) : i.y + labelHeight)));
  return { items: moved, width, height };
}

function shiftItem(it: TreeItem, dx: number): TreeItem {
  return it.kind === "edge" ? { ...it, x1: it.x1 + dx, x2: it.x2 + dx } : { ...it, x: it.x + dx };
}
