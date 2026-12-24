import type { Box } from "./types.ts";

export interface LayoutConfig {
  originX: number;
  originY: number;
  /** Largeur de la bande : textes et schémas y passent à la ligne ou y sont réduits. */
  columnWidth: number;
  blockGap: number;
  /** Espace avant un nouvel exercice. */
  sectionGap: number;
}

export interface LayoutState {
  /** Blocs de haut en bas. */
  order: string[];
  boxes: Record<string, Box>;
  /** Le prochain bloc ouvre un nouvel exercice. */
  section?: boolean;
}

export const DEFAULT_LAYOUT: LayoutConfig = {
  originX: 40,
  originY: 40,
  columnWidth: 760,
  blockGap: 28,
  sectionGap: 90,
};

type Size = { width: number; height: number };
type Placed = { box: Box; moved: Record<string, Box> };

/** Place les blocs du tableau les uns sous les autres, dans une seule bande qui descend sans fin. */
export class Layout {
  readonly cfg: LayoutConfig;
  private order: string[] = [];
  private boxes = new Map<string, Box>();
  private section = false;

  constructor(cfg: Partial<LayoutConfig> = {}) {
    this.cfg = { ...DEFAULT_LAYOUT, ...cfg };
  }

  get(id: string): Box | undefined {
    const b = this.boxes.get(id);
    return b && { ...b };
  }

  /** État sérialisable (sauvegarde de séance). */
  snapshot(): LayoutState {
    return { order: [...this.order], boxes: Object.fromEntries([...this.boxes].map(([id, b]) => [id, { ...b }])), section: this.section };
  }

  restore(state: LayoutState): void {
    this.order = [...state.order];
    this.boxes = new Map(Object.entries(state.boxes).map(([id, b]) => [id, { ...b }]));
    this.section = state.section ?? false;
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
  place(id: string, size: Size, floor?: number): Placed {
    if (this.boxes.has(id)) return this.resize(id, size);
    const { originX, originY, blockGap, sectionGap } = this.cfg;
    const last = this.boxes.get(this.order[this.order.length - 1]);
    const below = last ? last.y + last.height + (this.section ? sectionGap : blockGap) : originY;
    const y = floor !== undefined ? Math.max(below, floor + blockGap) : below;
    this.section = false;
    const box = { x: originX, y, width: this.clamp(size.width), height: size.height };
    this.order.push(id);
    this.boxes.set(id, box);
    return { box: { ...box }, moved: {} };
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
