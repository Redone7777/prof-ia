export type BoardCommand =
  | { type: "write_step"; id: string; number: number; text: string }
  | { type: "write_formula"; id: string; latex: string }
  | { type: "write_text"; id: string; text: string; style: "keyword" | "note" | "title" }
  | { type: "write_code"; id: string; code: string; language: string }
  | { type: "draw_diagram"; id: string; direction: "LR" | "TD"; nodes: DiagramNode[]; edges: DiagramEdge[] }
  | { type: "write_derivation"; id: string; nodes: DerivNode[] }
  | { type: "draw_tree"; id: string; nodes: TreeNode[] }
  | { type: "highlight"; targetId: string; kind: "circle" | "underline" | "arrow"; note?: string }
  | { type: "new_section" };

export const DIAGRAM_SHAPES = ["box", "round", "circle", "double_circle", "diamond"] as const;
export type DiagramShape = (typeof DIAGRAM_SHAPES)[number];
export interface DiagramNode {
  id: string;
  label: string;
  shape: DiagramShape;
}
export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
}

/** Jugement d'un arbre de dérivation : sa conclusion (TeX), la règle appliquée et les ids de ses prémisses. */
export interface DerivNode {
  id: string;
  judgment: string;
  rule?: string;
  premises: string[];
}

/** Nœud d'un arbre syntaxique (AST) : son étiquette et les ids de ses enfants, de gauche à droite. */
export interface TreeNode {
  id: string;
  label: string;
  children: string[];
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BoardItem {
  id: string;
  kind: BoardCommand["type"];
  summary: string;
  box: Box;
}
