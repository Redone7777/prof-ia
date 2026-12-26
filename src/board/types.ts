export type BoardCommand =
  | { type: "write_step"; id: string; number: number; text: string; color?: PenColor }
  | { type: "write_formula"; id: string; latex: string; color?: PenColor }
  | { type: "write_text"; id: string; text: string; style: "keyword" | "note" | "title"; color?: PenColor }
  | { type: "write_code"; id: string; code: string; language: string }
  | { type: "draw_diagram"; id: string; direction: "LR" | "TD"; nodes: DiagramNode[]; edges: DiagramEdge[]; color?: PenColor }
  | { type: "draw_sequence"; id: string; actors: SequenceActor[]; messages: SequenceMessage[] }
  | { type: "write_derivation"; id: string; nodes: DerivNode[]; color?: PenColor }
  | { type: "draw_tree"; id: string; nodes: TreeNode[]; color?: PenColor }
  | { type: "draw_mockup"; id: string; title?: string; widgets: MockupWidget[] }
  | { type: "highlight"; targetId: string; kind: MarkKind; line?: number; note?: string; color?: PenColor }
  | { type: "new_section" };

/** Couleurs de stylo (et de surligneur) disponibles pour le prof. */
export const PEN_COLORS = ["black", "blue", "red", "green", "orange", "purple", "yellow"] as const;
export type PenColor = (typeof PEN_COLORS)[number];
export const MARK_KINDS = ["circle", "underline", "arrow", "marker"] as const;
export type MarkKind = (typeof MARK_KINDS)[number];

/** Éléments d'une maquette d'écran (bibliothèque Excalidraw d'interface). */
export const MOCKUP_KINDS = ["text", "input", "textarea", "button", "checkbox", "radio", "toggle", "dropdown", "search", "slider", "image", "video"] as const;
export type MockupKind = (typeof MOCKUP_KINDS)[number];
export interface MockupWidget {
  kind: MockupKind;
  /** Texte de l'élément (bouton, champ, case…), ou légende d'une image. */
  label?: string;
  /** Case cochée, choix sélectionné, interrupteur allumé. */
  on?: boolean;
}

/** person, woman, man : un personnage dessiné, son nom écrit dessous (client, Alice, un thread…). */
export const DIAGRAM_SHAPES = ["box", "round", "circle", "double_circle", "diamond", "person", "woman", "man"] as const;
export type DiagramShape = (typeof DIAGRAM_SHAPES)[number];
export interface DiagramNode {
  id: string;
  label: string;
  shape: DiagramShape;
  color?: PenColor;
  /** Nom de la zone (fond coloré) qui contient ce nœud. */
  group?: string;
}
export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
  arrow?: (typeof ARROW_ENDS)[number];
  color?: PenColor;
}
/** Pointe à l'arrivée (par défaut), aux deux bouts, ou simple trait. */
export const ARROW_ENDS = ["end", "both", "none"] as const;

/** Échanges dans le temps : les acteurs (colonnes) et leurs messages, du premier au dernier. */
export interface SequenceActor {
  id: string;
  label: string;
  color?: PenColor;
}
export interface SequenceMessage {
  from: string;
  to: string;
  label: string;
  dashed?: boolean;
  color?: PenColor;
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
  /** Pour un bloc de code : place de chaque ligne du code source, relative au coin du bloc. */
  lines?: Box[];
}
