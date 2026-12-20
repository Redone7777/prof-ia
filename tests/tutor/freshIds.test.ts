import { expect, test } from "vitest";
import { FreshIds } from "../../src/tutor/freshIds.ts";
import type { BoardCommand } from "../../src/board/types.ts";

const step = (id: string): BoardCommand => ({ type: "write_step", id, number: 1, text: "a" });
const mark = (targetId: string): BoardCommand => ({ type: "highlight", targetId, kind: "circle" });

test("un id déjà au tableau avant la leçon devient un nouvel élément, et ses marquages le suivent", () => {
  const f = new FreshIds(["tree-1", "tree-1-2"]);
  expect(f.apply(step("tree-1"))).toMatchObject({ id: "tree-1-3" });
  expect(f.apply(mark("tree-1"))).toMatchObject({ targetId: "tree-1-3" });
  expect(f.apply(step("tree-1"))).toMatchObject({ id: "tree-1-3" }); // réécrit dans la même leçon : remplacé
});
test("un nouvel id et un ancien élément seulement désigné ne changent pas", () => {
  const f = new FreshIds(["title"]);
  expect(f.apply(step("s1"))).toEqual(step("s1"));
  expect(f.apply(mark("title"))).toEqual(mark("title"));
});
test("après new_section, les anciens ids sont libres", () => {
  const f = new FreshIds(["title"]);
  f.apply({ type: "new_section" });
  expect(f.apply(step("title"))).toEqual(step("title"));
});
