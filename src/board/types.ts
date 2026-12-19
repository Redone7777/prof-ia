export type BoardCommand =
  | { type: "write_step"; id: string; number: number; text: string }
  | { type: "write_formula"; id: string; latex: string }
  | { type: "write_text"; id: string; text: string; style: "keyword" | "note" | "title" }
  | { type: "write_code"; id: string; code: string; language: string }
  | { type: "draw_diagram"; id: string; mermaid: string }
  | { type: "highlight"; targetId: string; kind: "circle" | "underline" | "arrow"; note?: string }
  | { type: "clear_board" };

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
