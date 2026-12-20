import { expect, test } from "vitest";
import { Layout } from "../../src/board/layout.ts";
import type { Box } from "../../src/board/types.ts";

test("empile les blocs avec l'espacement", () => {
  const l = new Layout();
  expect(l.place("a", { width: 100, height: 50 }).box).toEqual({ x: 40, y: 40, width: 100, height: 50 });
  expect(l.place("b", { width: 100, height: 50 }).box.y).toBe(40 + 50 + 28);
});

test("passe à la colonne suivante quand la hauteur est dépassée", () => {
  const l = new Layout({ columnHeight: 200 });
  l.place("a", { width: 100, height: 150 });
  expect(l.place("b", { width: 100, height: 100 }).box).toMatchObject({ x: 40 + 560 + 80, y: 40 });
});

test("un bloc plus haut que la colonne occupe seul sa colonne", () => {
  const l = new Layout({ columnHeight: 200 });
  l.place("a", { width: 100, height: 50 });
  expect(l.place("big", { width: 100, height: 500 }).box).toMatchObject({ x: 680, y: 40 });
  expect(l.place("c", { width: 100, height: 20 }).box).toMatchObject({ x: 1320, y: 40 });
});

test("un id réutilisé reste en place et décale les suivants", () => {
  const l = new Layout();
  l.place("a", { width: 100, height: 50 });
  l.place("b", { width: 100, height: 50 });
  const r = l.place("a", { width: 100, height: 90 });
  expect(r.box).toMatchObject({ x: 40, y: 40, height: 90 });
  expect(r.moved.b.y).toBe(40 + 90 + 28);
  expect(l.get("b")!.y).toBe(40 + 90 + 28);
});

function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

test("aucun chevauchement sur 40 blocs de tailles variées", () => {
  const l = new Layout();
  const ids: string[] = [];
  for (let i = 0; i < 40; i++) {
    ids.push(`b${i}`);
    l.place(`b${i}`, { width: 80 + ((i * 37) % 600), height: 20 + ((i * 53) % 260) });
  }
  l.place("b3", { width: 300, height: 400 });
  const boxes = ids.map((id) => l.get(id)!);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) expect(overlaps(boxes[i], boxes[j]), `${ids[i]} / ${ids[j]}`).toBe(false);
});

test("largeur bornée à la colonne", () => {
  expect(new Layout().place("a", { width: 900, height: 10 }).box.width).toBe(560);
});

test("insertAfter place le bloc juste sous sa cible et décale les suivants", () => {
  const l = new Layout();
  l.place("a", { width: 100, height: 50 });
  l.place("b", { width: 100, height: 50 });
  const r = l.insertAfter("a", "n", { width: 100, height: 30 });
  expect(r.box).toMatchObject({ x: 40, y: 118, height: 30 });
  expect(r.moved.b.y).toBe(118 + 30 + 28);
});

test("insertAfter sur un id existant le redimensionne sur place", () => {
  const l = new Layout();
  l.place("a", { width: 100, height: 50 });
  l.insertAfter("a", "n", { width: 100, height: 30 });
  expect(l.insertAfter("a", "n", { width: 100, height: 60 }).box.y).toBe(118);
});
test("newColumn : le bloc suivant commence une nouvelle colonne", () => {
  const l = new Layout();
  l.place("a", { width: 100, height: 50 });
  l.newColumn();
  expect(l.place("b", { width: 100, height: 50 }).box).toEqual({ x: 40 + 560 + 80, y: 40, width: 100, height: 50 });
});
test("newColumn sur une colonne vide ne crée pas de colonne vide", () => {
  const l = new Layout();
  l.newColumn();
  expect(l.place("a", { width: 100, height: 50 }).box.x).toBe(40);
});
test("rename : un bloc renommé garde sa place et sert encore d'ancre", () => {
  const l = new Layout();
  l.place("a", { width: 100, height: 50 });
  l.rename(new Map([["a", "p1:a"]]));
  expect(l.get("a")).toBeUndefined();
  expect(l.get("p1:a")).toEqual({ x: 40, y: 40, width: 100, height: 50 });
  expect(l.insertAfter("p1:a", "n", { width: 10, height: 10 }).box.y).toBe(40 + 50 + 28);
});
test("snapshot / restore : la mise en page reprend exactement où elle en était", () => {
  const l = new Layout();
  l.place("a", { width: 100, height: 50 });
  l.newColumn();
  l.place("b", { width: 100, height: 50 });
  const copy = new Layout();
  copy.restore(JSON.parse(JSON.stringify(l.snapshot())));
  expect(copy.get("b")).toEqual(l.get("b"));
  expect(copy.place("c", { width: 10, height: 10 }).box).toEqual(l.place("c", { width: 10, height: 10 }).box);
});
