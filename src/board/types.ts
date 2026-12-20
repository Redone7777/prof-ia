export type BoardCommand =
  | { type: "write_step"; id: string; number: number; text: string }
  | { type: "write_formula"; id: string; latex: string }
  | { type: "write_text"; id: string; text: string; style: "keyword" | "note" | "title" }
  | { type: "write_code"; id: string; code: string; language: string }
  | { type: "draw_diagram"; id: string; direction: "LR" | "TD"; nodes: DiagramNode[]; edges: DiagramEdge[] }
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
