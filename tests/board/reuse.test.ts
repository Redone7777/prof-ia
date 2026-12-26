import { expect, test } from "vitest";
import { matchPrevious } from "../../src/board/reuse.ts";

const el = (o: Record<string, unknown>) => ({ id: String(o.id), version: 1, type: "rectangle", x: 0, y: 0, width: 100, height: 40, seed: 1, ...o });

test("un élément identique à un élément déjà dessiné est reconnu", () => {
  const before = [el({ id: "a", seed: 7 })];
  const after = [el({ id: "b", seed: 99 })];
  expect(matchPrevious(before, after).get("b")?.id).toBe("a");
});
test("un texte qui a seulement bougé (le schéma s'est recentré) est reconnu", () => {
  const before = [el({ id: "a", type: "text", text: "Thread 1", x: 10, y: 10 })];
  const after = [el({ id: "b", type: "text", text: "Thread 1", x: 80, y: 10 })];
  expect(matchPrevious(before, after).get("b")?.id).toBe("a");
});
test("un nouveau texte n'est pas reconnu", () => {
  const before = [el({ id: "a", type: "text", text: "Thread 1" })];
  const after = [el({ id: "b", type: "text", text: "Thread 1" }), el({ id: "c", type: "text", text: "Thread 2", y: 60 })];
  const m = matchPrevious(before, after);
  expect(m.get("b")?.id).toBe("a");
  expect(m.has("c")).toBe(false);
});
test("un ancien élément ne sert qu'une fois, en priorité à celui qui n'a pas bougé", () => {
  const before = [el({ id: "a", x: 0 }), el({ id: "b", x: 200 })];
  const after = [el({ id: "c", x: 200 }), el({ id: "d", x: 0 }), el({ id: "e", x: 400 })];
  const m = matchPrevious(before, after);
  expect(m.get("c")?.id).toBe("b");
  expect(m.get("d")?.id).toBe("a");
  expect(m.has("e")).toBe(false);
});
test("une flèche dont le tracé change n'est pas reconnue", () => {
  const before = [el({ id: "a", type: "arrow", points: [[0, 0], [100, 0]] })];
  const after = [el({ id: "b", type: "arrow", points: [[0, 0], [100, 60]] })];
  expect(matchPrevious(before, after).has("b")).toBe(false);
});
test("un élément d'une autre couleur n'est pas reconnu", () => {
  expect(matchPrevious([el({ id: "a", strokeColor: "#000" })], [el({ id: "b", strokeColor: "#f00" })]).has("b")).toBe(false);
});
