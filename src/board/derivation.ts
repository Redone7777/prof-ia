import type { DerivNode } from "./types.ts";

/** Écart entre deux prémisses voisines. */
const GAP = 56;
/** Débord de la barre de chaque côté du contenu. */
const PAD = 8;
/** Espace vertical entre une barre et ce qui est au-dessus ou au-dessous. */
const V = 6;
/** Espace entre une barre et le nom de sa règle. */
const LABEL_GAP = 8;

export type DerivItem =
  | { kind: "judgment"; node: DerivNode; x: number; y: number; width: number; height: number }
  | { kind: "bar"; x: number; y: number; width: number }
  | { kind: "label"; text: string; x: number; y: number };

interface Sub {
  items: DerivItem[];
  width: number;
  height: number;
  /** Position horizontale de la conclusion (pour centrer la barre du parent). */
  conclX: number;
  conclW: number;
}

/** La conclusion finale : le seul jugement qui n'est la prémisse d'aucun autre. */
export function derivationRoot(nodes: DerivNode[]): DerivNode {
  const used = new Set(nodes.flatMap((n) => n.premises));
  return nodes.find((n) => !used.has(n.id)) ?? nodes[0];
}

/**
 * Mise en page d'un arbre de dérivation : prémisses côte à côte, alignées sur leur conclusion
 * (quelle que soit la hauteur de leur sous-arbre), barre dessous, conclusion centrée, règle à droite.
 */
export function layoutDerivation(
  nodes: DerivNode[],
  size: (tex: string) => { width: number; height: number },
  labelWidth: (text: string) => number,
  labelHeight: number,
): { items: DerivItem[]; width: number; height: number } {
  const byId = new Map(nodes.map((n) => [n.id, n]));

  const lay = (node: DerivNode): Sub => {
    const j = size(node.judgment);
    const kids = node.premises.map((id) => byId.get(id)).filter((k): k is DerivNode => !!k).map(lay);
    if (kids.length === 0 && !node.rule) {
      return { items: [{ kind: "judgment", node, x: 0, y: 0, ...j }], width: j.width, height: j.height, conclX: 0, conclW: j.width };
    }
    const items: DerivItem[] = [];
    const rowH = Math.max(0, ...kids.map((k) => k.height));
    let cursor = 0;
    let left = 0;
    let right = 0;
    kids.forEach((k, i) => {
      const dy = rowH - k.height;
      for (const it of k.items) items.push({ ...it, x: it.x + cursor, y: it.y + dy });
      if (i === 0) left = cursor + k.conclX;
      right = cursor + k.conclX + k.conclW;
      cursor += k.width + GAP;
    });
    if (kids.length === 0) right = j.width;
    const center = (left + right) / 2;
    const jx = center - j.width / 2;
    const barY = kids.length > 0 ? rowH + V : labelHeight / 2;
    const barX = Math.min(left, jx) - PAD;
    const barW = Math.max(right, jx + j.width) + PAD - barX;
    items.push({ kind: "bar", x: barX, y: barY, width: barW });
    items.push({ kind: "judgment", node, x: jx, y: barY + V, ...j });
    if (node.rule) items.push({ kind: "label", text: node.rule, x: barX + barW + LABEL_GAP, y: barY - labelHeight / 2 });
    return normalize(items, jx, j.width, (it) => right0(it, labelWidth, labelHeight));
  };

  const root = lay(derivationRoot(nodes));
  return { items: root.items, width: root.width, height: root.height };
}

/** Bord droit et bas d'un élément. */
function right0(it: DerivItem, labelWidth: (t: string) => number, labelHeight: number): [number, number] {
  if (it.kind === "bar") return [it.x + it.width, it.y];
  if (it.kind === "label") return [it.x + labelWidth(it.text), it.y + labelHeight];
  return [it.x + it.width, it.y + it.height];
}

/** Ramène le coin haut gauche en (0, 0) et calcule la taille. */
function normalize(items: DerivItem[], jx: number, jw: number, extent: (it: DerivItem) => [number, number]): Sub {
  const minX = Math.min(...items.map((i) => i.x));
  const minY = Math.min(...items.map((i) => i.y));
  const moved = items.map((i) => ({ ...i, x: i.x - minX, y: i.y - minY }));
  const width = Math.max(...moved.map((i) => extent(i)[0]));
  const height = Math.max(...moved.map((i) => extent(i)[1]));
  return { items: moved, width, height, conclX: jx - minX, conclW: jw };
}
