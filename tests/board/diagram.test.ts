import { expect, test } from "vitest";
import { drawDiagram } from "../../src/board/diagram.ts";
import { MARKER, PEN } from "../../src/board/render.ts";
import type { BoardCommand, DiagramNode } from "../../src/board/types.ts";

type Diagram = Extract<BoardCommand, { type: "draw_diagram" }>;
const measure = (s: string, size: number) => s.length * size * 0.5;
const W = 760;
const node = (id: string, label = id, extra: Partial<DiagramNode> = {}): DiagramNode => ({ id, label, shape: "box", ...extra });
const draw = (d: Partial<Diagram>) => drawDiagram({ type: "draw_diagram", id: "g", direction: "LR", nodes: [], edges: [], ...d }, { measure, maxWidth: W }) as any[];
const shapes = (els: any[]) => els.filter((e) => e.label && e.type !== "arrow");
const arrows = (els: any[]) => els.filter((e) => e.type === "arrow");
const overlap = (a: any, b: any) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const right = (els: any[]) => Math.max(...els.map((e) => e.x + (e.width ?? 0))) - Math.min(...els.map((e) => e.x));
const chain = (n: number, label = "Étape") => ({
  nodes: Array.from({ length: n }, (_, i) => node(`n${i}`, `${label} ${i}`)),
  edges: Array.from({ length: n - 1 }, (_, i) => ({ from: `n${i}`, to: `n${i + 1}` })),
});

test("formes pastel au contour de la même couleur, texte noir lisible", () => {
  const [a, b] = shapes(draw({ nodes: [node("a", "A", { color: "green" }), node("b", "B", { color: "red" })] }));
  expect([a.backgroundColor, a.strokeColor, a.label.strokeColor]).toEqual([MARKER.green, PEN.green, PEN.black]);
  expect([b.backgroundColor, b.strokeColor]).toEqual([MARKER.red, PEN.red]);
});
test("sans couleur de nœud : celle du schéma, sinon une couleur selon la forme", () => {
  expect(shapes(draw({ color: "purple", nodes: [node("a")] }))[0].strokeColor).toBe(PEN.purple);
  const els = shapes(draw({ nodes: [node("a"), node("d", "d", { shape: "diamond" }), node("f", "f", { shape: "double_circle" })] }));
  expect(els.map((e) => e.backgroundColor)).toEqual([MARKER.blue, MARKER.yellow, MARKER.green]);
});
test("boîtes de même taille, cercles ronds et de même taille", () => {
  const boxes = shapes(draw({ nodes: [node("a", "PC"), node("b", "Routeur")] }));
  expect([boxes[0].width, boxes[0].height]).toEqual([boxes[1].width, boxes[1].height]);
  const circles = shapes(draw({ nodes: [node("a", "q0", { shape: "circle" }), node("b", "P1 ●", { shape: "circle" })] }));
  expect(circles[0].width).toBe(circles[0].height);
  expect(circles[0].width).toBe(circles[1].width);
});
test("une chaîne trop large passe de haut en bas au lieu de rétrécir le texte", () => {
  const short = shapes(draw(chain(3)));
  expect(short[1].x).toBeGreaterThan(short[0].x + short[0].width);
  const els = draw(chain(9, "Une étape assez longue"));
  expect(right(els)).toBeLessThanOrEqual(W);
  expect(shapes(els)[1].y).toBeGreaterThan(shapes(els)[0].y + shapes(els)[0].height);
  expect(shapes(els)[0].label.fontSize).toBeGreaterThanOrEqual(16);
});
test("les nœuds ne se chevauchent jamais", () => {
  const els = shapes(draw({ nodes: "abcdefgh".split("").map((c) => node(c, `Nœud ${c}`)), edges: ["ab", "ac", "ad", "be", "ce", "de", "ef", "fg", "ga", "ah"].map(([from, to]) => ({ from, to, label: "lien" })) }));
  for (const a of els) for (const b of els) if (a !== b) expect(overlap(a, b)).toBe(false);
});
test("une flèche relie les bords des formes, sans entrer dedans", () => {
  const els = draw({ nodes: [node("a"), node("b")], edges: [{ from: "a", to: "b" }] });
  const [a, b] = shapes(els);
  const [arrow] = arrows(els);
  expect(arrow.points).toHaveLength(2);
  expect(arrow.x).toBeGreaterThanOrEqual(a.x + a.width);
  expect(arrow.x + arrow.points[1][0]).toBeLessThanOrEqual(b.x);
  expect([arrow.start.id, arrow.end.id]).toEqual([a.id, b.id]);
});
test("étiquette de flèche : au point milieu du tracé, là où Excalidraw l'écrit, avec de la place autour", () => {
  const els = draw({ nodes: [node("a"), node("b")], edges: [{ from: "a", to: "b", label: "requête HTTP" }, { from: "b", to: "a", label: "réponse" }] });
  for (const arrow of arrows(els)) {
    expect(arrow.points.length % 2).toBe(1);
    expect(Math.abs(arrow.points.at(-1)[0])).toBeGreaterThan(measure(arrow.label.text, arrow.label.fontSize) + 30);
  }
  const mid = arrows(els).map((a) => a.y + a.points[(a.points.length - 1) / 2][1]);
  expect(Math.abs(mid[0] - mid[1])).toBeGreaterThan(20); // l'aller et le retour ne se superposent pas
});
test("boucle d'un nœud sur lui-même : une vraie flèche, plusieurs étiquettes réunies", () => {
  const els = draw({ nodes: [node("q", "q0", { shape: "circle" })], edges: [{ from: "q", to: "q", label: "a" }, { from: "q", to: "q", label: "b" }] });
  expect(arrows(els)).toHaveLength(1);
  expect(arrows(els)[0].points.length).toBeGreaterThanOrEqual(4);
  expect(shapes(els)[0].label.text).toBe("q0");
  expect(els.find((e) => e.type === "text").text).toBe("a, b");
});
test("flèche : pointillés, couleur, sans pointe ou double", () => {
  const [plain, none, both] = arrows(draw({ nodes: ["a", "b", "c", "d"].map((c) => node(c)), edges: [{ from: "a", to: "b", dashed: true, color: "red" }, { from: "b", to: "c", arrow: "none" }, { from: "c", to: "d", arrow: "both" }] }));
  expect([plain.strokeStyle, plain.strokeColor, plain.endArrowhead]).toEqual(["dashed", PEN.red, "arrow"]);
  expect([none.startArrowhead, none.endArrowhead]).toEqual([null, null]);
  expect([both.startArrowhead, both.endArrowhead]).toEqual(["arrow", "arrow"]);
});
test("zones : un fond nommé derrière ses nœuds, qui n'attrape pas les autres", () => {
  const els = draw({ nodes: [node("a", "PC1", { group: "LAN 1" }), node("b", "PC2", { group: "LAN 1" }), node("r", "Routeur"), node("c", "PC3", { group: "LAN 2" })], edges: [{ from: "a", to: "r" }, { from: "b", to: "r" }, { from: "r", to: "c" }] });
  const zones = els.filter((e) => e.type === "rectangle" && !e.label);
  expect(zones).toHaveLength(2);
  expect(els.indexOf(zones[1])).toBeLessThan(els.indexOf(shapes(els)[0]));
  const [a, b, r] = shapes(els);
  for (const s of [a, b]) expect(s.x > zones[0].x && s.x + s.width < zones[0].x + zones[0].width && s.y > zones[0].y && s.y + s.height < zones[0].y + zones[0].height).toBe(true);
  for (const z of zones) expect(overlap(z, r)).toBe(false);
  expect(overlap(zones[0], zones[1])).toBe(false);
  expect(els.filter((e) => e.type === "text").map((e) => e.text)).toEqual(["LAN 1", "LAN 2"]);
});
test("dessin progressif : une flèche arrive après les deux nœuds qu'elle relie, avant les suivants", () => {
  const els = draw(chain(3));
  expect(els.map((e) => (e.type === "arrow" ? "flèche" : "nœud"))).toEqual(["nœud", "nœud", "flèche", "nœud", "flèche"]);
});
test("TeX et symboles mal dessinés par la police : remplacés dans les étiquettes", () => {
  expect(shapes(draw({ nodes: [node("a", "$\\Box p$"), node("b", "x ≠ ∞")] })).map((e) => e.label.text)).toEqual(["□ p", "x ≭ ꝏ"]);
});
test("une décision a des flèches droites, étiquette au milieu", () => {
  const els = draw({ direction: "TD", nodes: [node("d", "Δ > 0 ?", { shape: "diamond" }), node("o", "2 solutions"), node("n", "Aucune")], edges: [{ from: "d", to: "o", label: "oui" }, { from: "d", to: "n", label: "non" }] });
  for (const { points: [, m, end] } of arrows(els)) expect([m[0], m[1]]).toEqual([expect.closeTo(end[0] / 2, 3), expect.closeTo(end[1] / 2, 3)]);
});
test("une flèche ne passe pas sur l'étiquette d'une autre", () => {
  const els = draw({ nodes: ["u", "f", "e", "a", "q", "b"].map((c, i) => node(c, c, i === 0 ? {} : { group: i < 3 ? "Navigateur" : "Serveur" })),
    edges: [{ from: "u", to: "f", label: "clic" }, { from: "f", to: "a", label: "requête" }, { from: "a", to: "b", label: "SQL" }, { from: "a", to: "q" }, { from: "f", to: "e" }, { from: "a", to: "f", label: "JSON" }] });
  const abs = (e: any) => e.points.map((p: number[]) => [e.x + p[0], e.y + p[1]]);
  for (const a of arrows(els).filter((e) => e.label)) {
    const [mx, my] = abs(a)[(a.points.length - 1) / 2];
    for (const b of arrows(els)) if (a !== b) abs(b).slice(1).forEach((p: number[], k: number) => {
      const q = abs(b)[k];
      for (let t = 0; t <= 1; t += 0.05) expect(Math.abs(q[0] + (p[0] - q[0]) * t - mx) < measure(a.label.text, 18) / 2 && Math.abs(q[1] + (p[1] - q[1]) * t - my) < 11).toBe(false);
    });
  }
});
test("schéma demandé de haut en bas mais plus haut que l'écran : en largeur s'il y tient", () => {
  const tall = (maxHeight: number) => drawDiagram({ type: "draw_diagram", id: "g", direction: "TD", ...chain(6) }, { measure, maxWidth: 1100, maxHeight }) as any[];
  const wide = shapes(tall(500));
  expect(wide[1].x).toBeGreaterThan(wide[0].x + wide[0].width); // de gauche à droite
  const kept = shapes(tall(2000));
  expect(kept[1].y).toBeGreaterThan(kept[0].y + kept[0].height); // assez de hauteur : le sens demandé
});
test("longue suite d'étapes, ni en ligne ni en colonne à l'écran : en serpentin sur plusieurs lignes", () => {
  const els = drawDiagram({ type: "draw_diagram", id: "g", direction: "LR", ...chain(7, "Une étape assez longue") }, { measure, maxWidth: 1000, maxHeight: 500 }) as any[];
  const s = shapes(els);
  const rows = [...new Set(s.map((e) => Math.round(e.y)))];
  expect(rows.length).toBeGreaterThan(1);
  expect(rows.length).toBeLessThan(7);
  expect(right(els)).toBeLessThanOrEqual(1000);
  for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length; j++) expect(overlap(s[i], s[j])).toBe(false);
  expect(arrows(els)).toHaveLength(6);
  expect(s[0].label.fontSize).toBeGreaterThanOrEqual(18);
});
test("serpentin : seulement pour une suite simple, pas pour un schéma qui se ramifie", () => {
  const tree = { nodes: ["a", "b", "c", "d", "e", "f", "g"].map((id) => node(id, `Une étape assez longue ${id}`)), edges: [{ from: "a", to: "b" }, { from: "a", to: "c" }, { from: "b", to: "d" }, { from: "c", to: "e" }, { from: "d", to: "f" }, { from: "e", to: "g" }] };
  const s = shapes(drawDiagram({ type: "draw_diagram", id: "g", direction: "TD", ...tree }, { measure, maxWidth: 1000, maxHeight: 300 }) as any[]);
  const at = (id: string) => s.find((e) => e.label.text.endsWith(` ${id}`));
  // Placement de dagre : deux frères restent au même niveau, en ligne ou en colonne.
  expect(Math.min(Math.abs(at("b").x - at("c").x), Math.abs(at("b").y - at("c").y))).toBeLessThan(1);
});
test("nœud personnage : un bonhomme avec son nom écrit dessous, relié par les flèches", () => {
  const els = draw({ nodes: [node("c", "Client", { shape: "person" }), node("s", "Serveur")], edges: [{ from: "c", to: "s", label: "demande" }] });
  const name = els.find((e) => e.type === "text" && e.text === "Client");
  const head = els.find((e) => e.type === "ellipse" && !e.label);
  expect(name && head).toBeTruthy();
  expect(name.y).toBeGreaterThan(head.y + head.height); // le nom sous la tête, pas dedans
  expect(els.filter((e) => e.type === "line").length).toBeGreaterThanOrEqual(5);
  const [arrow] = arrows(els);
  const figureRight = Math.max(...els.filter((e) => e.groupIds?.includes("g-c")).map((e) => e.x + (e.width ?? 0)));
  expect(arrow.x).toBeGreaterThanOrEqual(figureRight - 1); // la flèche part du bord du personnage
  expect(arrow.x).toBeLessThan(figureRight + 20);
});
