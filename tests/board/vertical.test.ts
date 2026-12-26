import { expect, test } from "vitest";
import { toVertical } from "../../src/board/vertical.ts";

const el = (id: string, boardId: string | undefined, x: number, y: number, more = {}) =>
  ({ id, version: 1, type: "rectangle", x, y, width: 100, height: 50, ...(boardId ? { customData: { boardId } } : {}), ...more });
const item = (id: string, x: number, y: number) => ({ id, kind: "write_step" as const, summary: id, box: { x, y, width: 100, height: 50 } });
const at = (snap: { elements: unknown[] }) => Object.fromEntries((snap.elements as any[]).map((e) => [e.id, [e.x, e.y]]));

/** Ancien format : exercice 1 sur deux colonnes, exercice 2 sur une troisième. */
const old = () => ({
  elements: [
    el("a1", "p1:a", 40, 40), el("b1", "p1:b", 40, 118), el("c1", "p1:c", 680, 40),
    el("c2", "p1:c-hl", 676, 36, { width: 108, height: 58 }), el("d1", "d", 1320, 40), el("libre", undefined, 700, 60),
  ],
  files: {}, part: 1,
  items: [item("p1:a", 40, 40), item("p1:b", 40, 118), item("p1:c", 680, 40), item("d", 1320, 40)],
  layout: { columns: [["p1:a", "p1:b"], ["p1:c"], ["d"]], boxes: Object.fromEntries([["p1:a", 40, 40], ["p1:b", 40, 118], ["p1:c", 680, 40], ["d", 1320, 40]].map(([id, x, y]) => [id, { x, y, width: 100, height: 50 }])) },
});

test("les colonnes s'empilent dans l'ordre ; marquages et dessins libres suivent leur colonne", () => {
  const v = toVertical(old() as any);
  expect(at(v)).toEqual({ a1: [40, 40], b1: [40, 118], c1: [40, 196], c2: [36, 192], libre: [60, 216], d1: [40, 336] });
  expect(v.layout.order).toEqual(["p1:a", "p1:b", "p1:c", "d"]);
  expect(v.items.map((i) => [i.id, i.box.x, i.box.y])).toEqual([["p1:a", 40, 40], ["p1:b", 40, 118], ["p1:c", 40, 196], ["d", 40, 336]]);
  expect(v.layout.boxes.d).toEqual({ x: 40, y: 336, width: 100, height: 50 });
});
test("une séance déjà verticale ne bouge pas", () => {
  const once = toVertical(old() as any);
  expect(toVertical(JSON.parse(JSON.stringify(once)))).toEqual(once);
});
test("liste d'éléments perdue : reconstruite depuis les dessins, sans réutiliser un numéro d'exercice", () => {
  const snap = { ...old(), items: [], part: 0, layout: { columns: [], boxes: {} } };
  (snap.elements[0] as any).text = "Titre";
  const v = toVertical(snap as any);
  expect(v.items.map((i) => i.id)).toEqual(["p1:a", "p1:b", "p1:c", "d"]);
  expect(v.items[0].summary).toBe("Titre");
  expect(v.part).toBe(1);
  expect(v.layout.order).toEqual(["p1:a", "p1:b", "p1:c", "d"]);
});
test("tableau vierge", () => {
  expect(toVertical({ elements: [], files: {}, items: [], part: 0, layout: { columns: [], boxes: {} } } as any).layout.order).toEqual([]);
});
test("séance enregistrée avec un cadre de code trop petit : il est élargi", () => {
  const snap = { elements: [el("cadre", "c", 40, 40, { width: 163 }), el("code", "c", 54, 54, { type: "text", fontFamily: 8, width: 218 }), el("autre", "d", 40, 120)], files: {}, part: 0, items: [], layout: { order: [], boxes: {} } };
  const widths = Object.fromEntries((toVertical(snap as any).elements as any[]).map((e) => [e.id, e.width]));
  expect(widths).toEqual({ cadre: 246, code: 218, autre: 100 });
});
test("tableau en deux colonnes (schéma à côté du texte) : rien ne bouge à la réouverture", () => {
  const snap = {
    elements: [el("t", "t1", 40, 40), el("f", "f1", 848, 40), el("t2", "t2", 40, 118)],
    files: {}, part: 0,
    items: [item("t1", 40, 40), item("f1", 848, 40), item("t2", 40, 118)],
    layout: { v: 2, order: ["t1", "f1", "t2"], boxes: { t1: { x: 40, y: 40, width: 100, height: 50 }, f1: { x: 848, y: 40, width: 100, height: 50 }, t2: { x: 40, y: 118, width: 100, height: 50 } } },
  };
  const v = toVertical(snap as any);
  expect(at(v)).toEqual({ t: [40, 40], f: [848, 40], t2: [40, 118] });
  expect(v.layout).toMatchObject({ v: 2, order: ["t1", "f1", "t2"] });
  expect(v.layout.boxes.f1).toEqual({ x: 848, y: 40, width: 100, height: 50 });
});
