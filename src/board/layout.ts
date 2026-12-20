import type { Box } from "./types.ts";

export interface LayoutConfig {
  originX: number;
  originY: number;
  columnWidth: number;
  columnGap: number;
  columnHeight: number;
  blockGap: number;
}

export interface LayoutState {
  columns: string[][];
  boxes: Record<string, Box>;
}

export const DEFAULT_LAYOUT: LayoutConfig = {
  originX: 40,
  originY: 40,
  columnWidth: 560,
  columnGap: 80,
  columnHeight: 900,
  blockGap: 28,
};

/** Place les blocs du tableau en colonnes, sans jamais les faire se chevaucher. */
export class Layout {
  readonly cfg: LayoutConfig;
  private columns: string[][] = [];
  private boxes = new Map<string, Box>();

  constructor(cfg: Partial<LayoutConfig> = {}) {
    this.cfg = { ...DEFAULT_LAYOUT, ...cfg };
  }

  get(id: string): Box | undefined {
    const b = this.boxes.get(id);
    return b && { ...b };
  }

  /** État sérialisable (sauvegarde de séance). */
  snapshot(): LayoutState {
    return { columns: this.columns.map((c) => [...c]), boxes: Object.fromEntries([...this.boxes].map(([id, b]) => [id, { ...b }])) };
  }

  restore(state: LayoutState): void {
    this.columns = state.columns.map((c) => [...c]);
    this.boxes = new Map(Object.entries(state.boxes).map(([id, b]) => [id, { ...b }]));
  }

  /** Le prochain bloc commencera une nouvelle colonne (si la colonne courante n'est pas vide). */
  newColumn(): void {
    const last = this.columns[this.columns.length - 1];
    if (last && last.length > 0) this.columns.push([]);
  }

  /** Renomme des blocs (ancien id → nouveau) sans les déplacer. */
  rename(names: Map<string, string>): void {
    for (const column of this.columns) column.forEach((id, i) => { if (names.has(id)) column[i] = names.get(id)!; });
    for (const [from, to] of names) {
      const b = this.boxes.get(from);
      if (b) { this.boxes.delete(from); this.boxes.set(to, b); }
    }
  }

  place(id: string, size: { width: number; height: number }): { box: Box; moved: Record<string, Box> } {
    const width = Math.min(size.width, this.cfg.columnWidth);
    const existing = this.boxes.get(id);
    if (existing) return this.resize(id, existing, width, size.height);

    const { originY, columnHeight, blockGap } = this.cfg;
    let column: string[] | undefined = this.columns[this.columns.length - 1];
    let y = originY;
    if (column && column.length > 0) {
      const last = this.boxes.get(column[column.length - 1])!;
      y = last.y + last.height + blockGap;
      if (y + size.height > originY + columnHeight) column = undefined;
    }
    if (!column) {
      column = [];
      this.columns.push(column);
      y = originY;
    }
    const box = { x: this.columnX(this.columns.length - 1), y, width, height: size.height };
    column.push(id);
    this.boxes.set(id, box);
    return { box: { ...box }, moved: {} };
  }

  /** Insère un bloc juste sous `afterId` (même colonne) et décale les blocs suivants. */
  insertAfter(afterId: string, id: string, size: { width: number; height: number }): { box: Box; moved: Record<string, Box> } {
    const width = Math.min(size.width, this.cfg.columnWidth);
    const existing = this.boxes.get(id);
    if (existing) return this.resize(id, existing, width, size.height);
    const target = this.boxes.get(afterId);
    if (!target) return this.place(id, size);
    const column = this.columns.find((c) => c.includes(afterId))!;
    const box = { x: target.x, y: target.y + target.height + this.cfg.blockGap, width, height: size.height };
    const index = column.indexOf(afterId) + 1;
    const moved: Record<string, Box> = {};
    for (const other of column.slice(index)) {
      const b = this.boxes.get(other)!;
      b.y += size.height + this.cfg.blockGap;
      moved[other] = { ...b };
    }
    column.splice(index, 0, id);
    this.boxes.set(id, box);
    return { box: { ...box }, moved };
  }

  private resize(id: string, box: Box, width: number, height: number) {
    const delta = height - box.height;
    box.width = width;
    box.height = height;
    const moved: Record<string, Box> = {};
    const column = this.columns.find((c) => c.includes(id))!;
    if (delta !== 0) {
      for (const other of column.slice(column.indexOf(id) + 1)) {
        const b = this.boxes.get(other)!;
        b.y += delta;
        moved[other] = { ...b };
      }
    }
    return { box: { ...box }, moved };
  }

  private columnX(index: number): number {
    return this.cfg.originX + index * (this.cfg.columnWidth + this.cfg.columnGap);
  }
}
