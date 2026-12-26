import type { Box } from "./types.ts";

export interface LayoutConfig {
  originX: number;
  originY: number;
  /** Largeur de la bande : textes et schémas y passent à la ligne ou y sont réduits. */
  columnWidth: number;
  blockGap: number;
  /** Espace avant un nouvel exercice. */
  sectionGap: number;
  /** Colonne des textes ; un schéma peut se mettre à sa droite si l'écran est assez large. */
  textWidth: number;
  columnGap: number;
  /** En dessous, pas de colonne de droite : tout reste dans une seule bande. */
  minSideWidth: number;
}

/**
 * text : colonne de gauche. figure : à droite du texte qui l'annonce si elle y tient, sinon dessous.
 * full : sous tout ce qui précède (titres, blocs larges).
 */
export type BlockKind = "text" | "figure" | "full";

export interface LayoutState {
  /** Blocs de haut en bas. */
  order: string[];
  boxes: Record<string, Box>;
  /** Le prochain bloc ouvre un nouvel exercice. */
  section?: boolean;
  /** 2 : blocs placés sur deux colonnes, à garder tels quels à la réouverture. */
  v?: 2;
}

export const DEFAULT_LAYOUT: LayoutConfig = {
  originX: 40,
  originY: 40,
  columnWidth: 760,
  blockGap: 28,
  sectionGap: 90,
  textWidth: 760,
  columnGap: 48,
  minSideWidth: 280,
};

type Size = { width: number; height: number };
type Placed = { box: Box; moved: Record<string, Box> };

/**
 * Place les blocs du tableau les uns sous les autres, dans une bande qui descend sans fin. Sur un écran large,
 * un schéma étroit se met à droite du texte qui l'annonce, et les textes suivants continuent à gauche.
 */
export class Layout {
  readonly cfg: LayoutConfig;
  private order: string[] = [];
  private boxes = new Map<string, Box>();
  private section = false;
  /** Sorte du dernier bloc placé : un schéma ne va à droite que s'il suit un texte. */
  private lastKind: BlockKind = "full";

  constructor(cfg: Partial<LayoutConfig> = {}) {
    this.cfg = { ...DEFAULT_LAYOUT, ...cfg };
  }

  get(id: string): Box | undefined {
    const b = this.boxes.get(id);
    return b && { ...b };
  }

  /** État sérialisable (sauvegarde de séance). */
  snapshot(): LayoutState {
    return { order: [...this.order], boxes: Object.fromEntries([...this.boxes].map(([id, b]) => [id, { ...b }])), section: this.section, v: 2 };
  }

  restore(state: LayoutState): void {
    this.order = [...state.order];
    this.boxes = new Map(Object.entries(state.boxes).map(([id, b]) => [id, { ...b }]));
    this.section = state.section ?? false;
    this.lastKind = "full";
  }

  /** Le prochain bloc s'écrira plus bas, après un plus grand espace. */
  newSection(): void {
    this.section = this.order.length > 0;
  }

  /** Renomme des blocs (ancien id → nouveau) sans les déplacer. */
  rename(names: Map<string, string>): void {
    this.order = this.order.map((id) => names.get(id) ?? id);
    for (const [from, to] of names) {
      const b = this.boxes.get(from);
      if (b) { this.boxes.delete(from); this.boxes.set(to, b); }
    }
  }

  /** `floor` : bas de ce que l'élève a dessiné ; le bloc va dessous plutôt que par-dessus. */
  place(id: string, size: Size, { floor, kind = "full" }: { floor?: number; kind?: BlockKind } = {}): Placed {
    if (this.boxes.has(id)) return this.resize(id, size);
    const { originX, blockGap, sectionGap } = this.cfg;
    const width = this.clamp(size.width);
    const gap = this.section ? sectionGap : blockGap;
    const side = this.section ? null : this.sideSlot(kind, width, floor);
    let box: Box;
    if (side !== null) box = { x: this.rightX(), y: side, width, height: size.height };
    else {
      // Un texte étroit ne passe que sous la colonne de gauche ; le reste, sous tout.
      const narrowText = kind === "text" && !this.section && originX + width <= this.rightX() - this.cfg.columnGap;
      const below = this.bottom(narrowText ? (b) => b.x < this.rightX() : () => true);
      const y = below === null ? this.cfg.originY : below + gap;
      box = { x: originX, y: floor !== undefined ? Math.max(y, floor + blockGap) : y, width, height: size.height };
    }
    this.section = false;
    this.lastKind = side !== null ? "full" : kind;
    this.order.push(id);
    this.boxes.set(id, box);
    return { box: { ...box }, moved: {} };
  }

  /** Haut d'un schéma à droite du texte qu'il suit, ou null s'il n'y a pas la place juste à côté de ce texte. */
  private sideSlot(kind: BlockKind, width: number, floor?: number): number | null {
    const text = this.boxes.get(this.order[this.order.length - 1]);
    const room = this.cfg.columnWidth - this.cfg.textWidth - this.cfg.columnGap;
    if (kind !== "figure" || this.lastKind !== "text" || !text || room < this.cfg.minSideWidth || width > room) return null;
    const right = this.bottom((b) => b.x + b.width > this.rightX());
    let y = Math.max(text.y, right === null ? -Infinity : right + this.cfg.blockGap);
    if (floor !== undefined) y = Math.max(y, floor + this.cfg.blockGap);
    return y <= text.y + text.height ? y : null;
  }

  private rightX(): number {
    return this.cfg.originX + this.cfg.textWidth + this.cfg.columnGap;
  }

  /** Bas du plus bas des blocs retenus, ou null s'il n'y en a aucun. */
  private bottom(keep: (b: Box) => boolean): number | null {
    let low: number | null = null;
    for (const b of this.boxes.values()) if (keep(b)) low = Math.max(low ?? -Infinity, b.y + b.height);
    return low;
  }

  /** Insère un bloc juste sous `afterId` et décale tout ce qui suit. */
  insertAfter(afterId: string, id: string, size: Size): Placed {
    if (this.boxes.has(id)) return this.resize(id, size);
    const target = this.boxes.get(afterId);
    if (!target) return this.place(id, size);
    const box = { x: target.x, y: target.y + target.height + this.cfg.blockGap, width: this.clamp(size.width), height: size.height };
    const moved = this.shiftAfter(afterId, size.height + this.cfg.blockGap);
    this.order.splice(this.order.indexOf(afterId) + 1, 0, id);
    this.boxes.set(id, box);
    return { box: { ...box }, moved };
  }

  private resize(id: string, size: Size): Placed {
    const box = this.boxes.get(id)!;
    const moved = this.shiftAfter(id, size.height - box.height);
    box.width = this.clamp(size.width);
    box.height = size.height;
    return { box: { ...box }, moved };
  }

  private shiftAfter(id: string, delta: number): Record<string, Box> {
    const moved: Record<string, Box> = {};
    if (delta === 0) return moved;
    for (const other of this.order.slice(this.order.indexOf(id) + 1)) {
      const b = this.boxes.get(other)!;
      b.y += delta;
      moved[other] = { ...b };
    }
    return moved;
  }

  private clamp(width: number): number {
    return Math.min(width, this.cfg.columnWidth);
  }
}
