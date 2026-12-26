import type { BoardSnapshot } from "./BoardEngine.ts";
import { DEFAULT_LAYOUT } from "./layout.ts";
import { edgesOf, FONT } from "./render.ts";
import type { BoardItem, Box } from "./types.ts";

type El = Record<string, any> & { id: string; version: number };

/** Pas des colonnes dans les séances enregistrées avant le tableau vertical (560 px + 80 d'écart). */
const OLD_PITCH = 640;

/** Bloc auquel appartient un élément (un marquage `<id>-hl` appartient à sa cible). */
const ownerOf = (e: El): string | undefined => e.customData?.boardId?.replace(/-hl\d*$/, "");
const partOf = (id: string) => Number(/^p(\d+):/.exec(id)?.[1] ?? 0);

/** Rectangle qui entoure des éléments. */
export function bounds(elements: El[]): Box {
  const edges = elements.map((e) => edgesOf(e, e.width, e.height));
  const left = Math.min(...edges.map((b) => b.left));
  const top = Math.min(...edges.map((b) => b.top));
  const right = Math.max(...edges.map((b) => b.right));
  const bottom = Math.max(...edges.map((b) => b.bottom));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * Remet un tableau enregistré en une seule bande verticale : les anciennes colonnes sont empilées
 * dans l'ordre, chacune d'un bloc (marquages et dessins de l'élève compris). Les blocs absents
 * de la liste sont retrouvés grâce à leurs dessins.
 */
export function toVertical(snap: BoardSnapshot): BoardSnapshot {
  const elements = widenCodeFrames(snap.elements as El[]);
  const { originX, originY, blockGap, sectionGap } = DEFAULT_LAYOUT;
  const drawn = new Map<string, El[]>();
  for (const e of elements) {
    const id = ownerOf(e);
    if (id) drawn.set(id, [...(drawn.get(id) ?? []), e]);
  }
  const boxes = new Map(Object.entries(snap.layout.boxes));
  for (const [id, els] of drawn) {
    const own = els.filter((e) => e.customData?.boardId === id);
    if (!boxes.has(id)) boxes.set(id, bounds(own.length > 0 ? own : els));
  }

  // Colonnes d'origine, de gauche à droite, et leur déplacement vers la bande. Un tableau en deux colonnes
  // (schémas à côté du texte, v2) est déjà à la bonne place : une seule « colonne », rien ne bouge.
  const twoColumns = snap.layout.v === 2;
  const columnOf = (x: number) => (twoColumns ? 0 : Math.max(0, Math.round((x - originX) / OLD_PITCH)));
  const columns = new Map<number, string[]>();
  for (const [id, b] of boxes) columns.set(columnOf(b.x), [...(columns.get(columnOf(b.x)) ?? []), id]);
  const order: string[] = [];
  const shifts: { column: number; dx: number; dy: number }[] = [];
  let bottom: number | null = null;
  for (const column of [...columns.keys()].sort((a, b) => a - b)) {
    const ids = columns.get(column)!.sort((a, b) => boxes.get(a)!.y - boxes.get(b)!.y);
    const top = boxes.get(ids[0])!.y;
    const gap = order.length > 0 && partOf(order[order.length - 1]) !== partOf(ids[0]) ? sectionGap : blockGap;
    const dy: number = bottom === null ? 0 : bottom + gap - top;
    shifts.push({ column, dx: -column * OLD_PITCH, dy });
    bottom = Math.max(...ids.map((id) => boxes.get(id)!.y + boxes.get(id)!.height)) + dy;
    order.push(...ids);
  }
  const shiftAt = (x: number) => {
    const column = twoColumns ? 0 : Math.max(0, Math.floor((x - originX / 2) / OLD_PITCH));
    return shifts.findLast((s) => s.column <= column) ?? { dx: 0, dy: 0 };
  };
  const moveBox = (b: Box): Box => {
    const { dx, dy } = shifts.find((s) => s.column === columnOf(b.x)) ?? { dx: 0, dy: 0 };
    return { ...b, x: b.x + dx, y: b.y + dy };
  };

  const moved = elements.map((e) => {
    const box = boxes.get(ownerOf(e) ?? "");
    const { dx, dy } = box ? shifts.find((s) => s.column === columnOf(box.x))! : shiftAt(e.x);
    return dx || dy ? { ...e, x: e.x + dx, y: e.y + dy, version: e.version + 1 } : e;
  });
  const known = new Set(snap.items.map((i) => i.id));
  const items: BoardItem[] = [
    ...snap.items.map((i) => ({ ...i, box: moveBox(boxes.get(i.id) ?? i.box) })),
    ...order.filter((id) => !known.has(id)).map((id): BoardItem => ({ id, kind: "write_text", summary: summaryOf(drawn.get(id) ?? []), box: moveBox(boxes.get(id)!) })),
  ];
  return {
    ...snap,
    elements: moved,
    items,
    part: Math.max(snap.part, ...order.map(partOf)),
    layout: {
      order,
      boxes: Object.fromEntries(order.map((id) => [id, moveBox(boxes.get(id)!)])),
      section: snap.layout.section ?? false,
      ...(twoColumns ? { v: 2 as const } : {}),
    },
  };
}

/** Les cadres de code étaient mesurés avec la mauvaise police (avant le 20/12/2026) : on élargit ceux qui sont trop petits. */
function widenCodeFrames(elements: El[]): El[] {
  return elements.map((e) => {
    if (e.type !== "rectangle" || !ownerOf(e)) return e;
    const code = elements.find((t) => t.type === "text" && t.fontFamily === FONT.ComicShanns && t.customData?.boardId === e.customData?.boardId);
    const width = code ? code.x - e.x + code.width + (code.x - e.x) : 0;
    return code && code.x + code.width > e.x + e.width ? { ...e, width, version: e.version + 1 } : e;
  });
}

function summaryOf(els: El[]): string {
  const text = els.map((e) => e.originalText ?? e.text).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  return text.length > 60 ? `${text.slice(0, 57)}…` : text || "dessin";
}
