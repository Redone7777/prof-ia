import { expect, test } from "vitest";
import { drawSequence } from "../../src/board/sequence.ts";
import { PEN } from "../../src/board/render.ts";
import type { BoardCommand } from "../../src/board/types.ts";

type Sequence = Extract<BoardCommand, { type: "draw_sequence" }>;
const measure = (s: string, size: number) => s.length * size * 0.5;
const W = 760;
const draw = (actors: Sequence["actors"], messages: Sequence["messages"]) => drawSequence({ type: "draw_sequence", id: "s", actors, messages }, { measure, maxWidth: W }) as any[];
const CS = [{ id: "c", label: "Client" }, { id: "s", label: "Serveur" }];
const arrows = (els: any[]) => els.filter((e) => e.type === "arrow");

test("poignée de main TCP : deux colonnes, trois flèches horizontales de haut en bas", () => {
  const els = draw(CS, [{ from: "c", to: "s", label: "SYN (seq=x)" }, { from: "s", to: "c", label: "SYN-ACK (ack=x+1, seq=y)", dashed: true }, { from: "c", to: "s", label: "ACK (ack=y+1)" }]);
  const a = arrows(els);
  expect(a).toHaveLength(3);
  expect(a.map((e) => Math.sign(e.points[1][0]))).toEqual([1, -1, 1]);
  expect(a.every((e) => e.points[1][1] === 0)).toBe(true);
  expect(a[0].y < a[1].y && a[1].y < a[2].y).toBe(true);
  expect(a.map((e) => e.strokeStyle)).toEqual(["solid", "dashed", "solid"]);
  expect(a[0].strokeColor).not.toBe(a[1].strokeColor); // couleur de celui qui envoie
  expect(els.filter((e) => e.type === "line" && e.strokeStyle === "dashed")).toHaveLength(2);
});
test("chaque message est écrit au-dessus de sa flèche et entre ses deux colonnes", () => {
  const els = draw(CS, [{ from: "c", to: "s", label: "une requête HTTP assez longue" }]);
  const [arrow] = arrows(els);
  const text = els.find((e) => e.type === "text");
  const lines = text.text.split("\n");
  expect(text.y + lines.length * text.fontSize * 1.25).toBeLessThanOrEqual(arrow.y);
  expect(Math.max(...lines.map((l: string) => measure(l, text.fontSize)))).toBeLessThan(Math.abs(arrow.points[1][0]));
});
test("beaucoup d'acteurs et de longs messages : tout tient dans la largeur du tableau", () => {
  const actors = ["Navigateur", "Serveur web", "API", "Base de données", "Cache"].map((label, i) => ({ id: `a${i}`, label }));
  const els = draw(actors, [0, 1, 2, 3].map((i) => ({ from: `a${i}`, to: `a${i + 1}`, label: "demande la page du profil utilisateur" })));
  const xs = els.flatMap((e) => (e.points ? e.points.map((p: number[]) => e.x + p[0]) : [e.x, e.x + (e.width ?? Math.max(...e.text.split("\n").map((l: string) => measure(l, e.fontSize))))]));
  expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(W);
});
test("action interne (de soi à soi) : une boucle à droite de la colonne", () => {
  const els = draw(CS, [{ from: "s", to: "s", label: "vérifie le mot de passe" }, { from: "s", to: "c", label: "ok", color: "green" }]);
  const [self, ok] = arrows(els);
  expect(self.points[0][0]).toBe(0);
  expect(self.points.at(-1)[0]).toBe(0);
  expect(Math.max(...self.points.map((p: number[]) => p[0]))).toBeGreaterThan(20);
  expect(ok.y).toBeGreaterThan(self.y + self.points.at(-1)[1]);
  expect(ok.strokeColor).toBe(PEN.green);
});
test("acteurs sans message : les colonnes se posent avant les échanges", () => {
  const els = draw(CS, []);
  expect(els.filter((e) => e.label).map((e) => e.label.text)).toEqual(["Client", "Serveur"]);
  for (const l of els.filter((e) => e.type === "line")) expect(l.height).toBeGreaterThan(15);
});
