import type { BoardCommand } from "../board/types.ts";

/**
 * Une leçon n'écrase jamais ce qu'une leçon précédente a écrit : si elle reprend un id déjà au tableau,
 * l'élément est écrit à la suite sous un nouvel id (tree-1 → tree-1-2), et ses marquages le suivent.
 */
export class FreshIds {
  private taken: Set<string>;
  private names = new Map<string, string>();

  constructor(existing: Iterable<string>) {
    this.taken = new Set(existing);
  }

  apply(cmd: BoardCommand): BoardCommand {
    if (cmd.type === "new_section") {
      // Les éléments précédents sont archivés (p1:…) : leurs ids redeviennent libres.
      this.taken.clear();
      this.names.clear();
      return cmd;
    }
    if (cmd.type === "highlight") return { ...cmd, targetId: this.names.get(cmd.targetId) ?? cmd.targetId };
    if (this.taken.has(cmd.id) && !this.names.has(cmd.id)) {
      let n = 2;
      while (this.taken.has(`${cmd.id}-${n}`)) n++;
      this.names.set(cmd.id, `${cmd.id}-${n}`);
    }
    return { ...cmd, id: this.names.get(cmd.id) ?? cmd.id };
  }
}
