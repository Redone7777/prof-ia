import { describe, expect, test } from "vitest";
import { Layout } from "../../src/board/layout.ts";
import type { Box } from "../../src/board/types.ts";

test("empile les blocs avec l'espacement", () => {
  const l = new Layout();
  expect(l.place("a", { width: 100, height: 50 }).box).toEqual({ x: 40, y: 40, width: 100, height: 50 });
  expect(l.place("b", { width: 100, height: 50 }).box.y).toBe(40 + 50 + 28);
});

test("tout descend dans une seule bande, sans limite de hauteur", () => {
  const l = new Layout();
  let bottom = 0;
  for (let i = 0; i < 30; i++) {
    const { box } = l.place(`b${i}`, { width: 100, height: 300 });
    expect(box.x).toBe(40);
    expect(box.y).toBeGreaterThan(bottom);
    bottom = box.y + box.height;
  }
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

test("largeur bornée à la bande", () => {
  expect(new Layout().place("a", { width: 900, height: 10 }).box.width).toBe(760);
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
test("newSection : la suite s'écrit plus bas, après un plus grand espace", () => {
  const l = new Layout();
  l.place("a", { width: 100, height: 50 });
  l.newSection();
  expect(l.place("b", { width: 100, height: 50 }).box).toEqual({ x: 40, y: 40 + 50 + 90, width: 100, height: 50 });
  expect(l.place("c", { width: 100, height: 50 }).box.y).toBe(180 + 50 + 28);
});
test("newSection sur un tableau vide ne laisse pas de trou", () => {
  const l = new Layout();
  l.newSection();
  expect(l.place("a", { width: 100, height: 50 }).box.y).toBe(40);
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
  l.place("b", { width: 100, height: 50 });
  l.newSection();
  const copy = new Layout();
  copy.restore(JSON.parse(JSON.stringify(l.snapshot())));
  expect(copy.get("b")).toEqual(l.get("b"));
  expect(copy.place("c", { width: 10, height: 10 }).box).toEqual(l.place("c", { width: 10, height: 10 }).box);
});

test("le prof écrit sous ce que l'élève a dessiné, pas par-dessus", () => {
  const l = new Layout();
  l.place("a", { width: 100, height: 50 }); // y 40 → 90
  expect(l.place("b", { width: 100, height: 50 }, { floor: 300 }).box.y).toBe(300 + 28);
  expect(l.place("c", { width: 100, height: 50 }, { floor: 100 }).box.y).toBe(328 + 50 + 28); // dessin plus haut : rien ne change
});

describe("deux colonnes sur un écran large : un schéma se met à côté du texte qui l'annonce", () => {
  const wide = () => new Layout({ columnWidth: 1400 });
  const RIGHT = 40 + 760 + 48;
  test("le schéma va à droite du texte, et les textes suivants continuent à gauche, à côté de lui", () => {
    const l = wide();
    l.place("t1", { width: 600, height: 35 }, { kind: "text" });
    expect(l.place("f", { width: 400, height: 266 }, { kind: "figure" }).box).toEqual({ x: RIGHT, y: 40, width: 400, height: 266 });
    expect(l.place("t2", { width: 500, height: 35 }, { kind: "text" }).box).toEqual({ x: 40, y: 40 + 35 + 28, width: 500, height: 35 });
    expect(l.place("t3", { width: 500, height: 35 }, { kind: "text" }).box.y).toBe(103 + 35 + 28);
    // Un titre ou un bloc large passe sous tout ce qui précède, schéma compris.
    expect(l.place("titre", { width: 300, height: 42 }, { kind: "full" }).box).toMatchObject({ x: 40, y: 40 + 266 + 28 });
  });
  test("le texte suivant passe aussi sous le schéma s'il est trop large pour rester à gauche", () => {
    const l = wide();
    l.place("t1", { width: 600, height: 35 }, { kind: "text" });
    l.place("f", { width: 400, height: 266 }, { kind: "figure" });
    expect(l.place("t2", { width: 900, height: 35 }, { kind: "text" }).box.y).toBe(40 + 266 + 28);
  });
  test("un schéma trop large pour la colonne de droite passe dessous, sur toute la largeur", () => {
    const l = wide();
    l.place("t1", { width: 600, height: 35 }, { kind: "text" });
    expect(l.place("f", { width: 900, height: 200 }, { kind: "figure" }).box).toMatchObject({ x: 40, y: 40 + 35 + 28 });
  });
  test("après un titre ou un autre schéma, le schéma ne se met pas à côté", () => {
    const l = wide();
    l.place("titre", { width: 300, height: 42 }, { kind: "full" });
    expect(l.place("f", { width: 400, height: 100 }, { kind: "figure" }).box).toMatchObject({ x: 40, y: 40 + 42 + 28 });
    expect(l.place("g", { width: 400, height: 100 }, { kind: "figure" }).box).toMatchObject({ x: 40, y: 110 + 100 + 28 });
  });
  test("un schéma qui ne pourrait commencer qu'après la fin de son texte passe dessous, à gauche", () => {
    const l = wide();
    l.place("t1", { width: 600, height: 35 }, { kind: "text" });
    l.place("f", { width: 400, height: 266 }, { kind: "figure" });
    l.place("t2", { width: 600, height: 35 }, { kind: "text" });
    // La colonne de droite est prise par f jusqu'à 306 : g serait loin de t2.
    expect(l.place("g", { width: 400, height: 100 }, { kind: "figure" }).box).toMatchObject({ x: 40, y: 40 + 266 + 28 });
  });
  test("écran étroit : une seule colonne, comme avant", () => {
    const l = new Layout({ columnWidth: 760 });
    l.place("t1", { width: 600, height: 35 }, { kind: "text" });
    expect(l.place("f", { width: 300, height: 100 }, { kind: "figure" }).box).toMatchObject({ x: 40, y: 40 + 35 + 28 });
  });
  test("le tableau enregistré garde ses deux colonnes", () => {
    const l = wide();
    l.place("t1", { width: 600, height: 35 }, { kind: "text" });
    l.place("f", { width: 400, height: 266 }, { kind: "figure" });
    expect(l.snapshot().v).toBe(2);
  });
});
