import { Behavior } from "@google/genai";
import { expect, test } from "vitest";
import { parseToolCall, TOOL_DECLARATIONS } from "../../shared/tools.ts";

test("write_step valide", () => {
  expect(parseToolCall("write_step", { id: "step-1", number: 1, text: "a = 2" }))
    .toEqual({ ok: true, command: { type: "write_step", id: "step-1", number: 1, text: "a = 2" } });
});
test("highlight : target_id → targetId, kind par défaut circle", () => {
  expect(parseToolCall("highlight", { target_id: "step-2" }))
    .toEqual({ ok: true, command: { type: "highlight", targetId: "step-2", kind: "circle" } });
});
test("highlight avec note et kind", () => {
  expect(parseToolCall("highlight", { target_id: "s", kind: "arrow", note: "ici" }))
    .toEqual({ ok: true, command: { type: "highlight", targetId: "s", kind: "arrow", note: "ici" } });
});
test("id manquant → erreur", () => { expect(parseToolCall("write_formula", { latex: "x" }).ok).toBe(false); });
test("type incorrect → erreur", () => { expect(parseToolCall("write_step", { id: "s", number: "1", text: 3 }).ok).toBe(false); });
test("outil inconnu → erreur", () => { expect(parseToolCall("draw_cat", {}).ok).toBe(false); });

test("style invalide → erreur", () => { expect(parseToolCall("write_text", { id: "t", text: "x", style: "big" }).ok).toBe(false); });
test("write_code valide", () => {
  expect(parseToolCall("write_code", { id: "c", code: "print(1)", language: "python" }))
    .toEqual({ ok: true, command: { type: "write_code", id: "c", code: "print(1)", language: "python" } });
});

test("chaque outil déclaré est non bloquant", () => {
  expect(TOOL_DECLARATIONS.map((t) => t.name).sort()).toEqual(["draw_diagram","highlight","new_section","write_code","write_formula","write_step","write_text"]);
  for (const t of TOOL_DECLARATIONS) expect(t.behavior).toBe(Behavior.NON_BLOCKING);
});
test("new_section sans argument ; clear_board n'existe plus", () => {
  expect(parseToolCall("new_section", undefined)).toEqual({ ok: true, command: { type: "new_section" } });
  expect(parseToolCall("clear_board", undefined).ok).toBe(false);
});
test("draw_diagram : nœuds et flèches structurés, forme et direction par défaut", () => {
  const r = parseToolCall("draw_diagram", { id: "g", nodes: [{ id: "a", label: "A" }, { id: "b", label: "B", shape: "circle" }], edges: [{ from: "a", to: "b", label: "x" }] });
  expect(r).toEqual({ ok: true, command: { type: "draw_diagram", id: "g", direction: "LR",
    nodes: [{ id: "a", label: "A", shape: "box" }, { id: "b", label: "B", shape: "circle" }], edges: [{ from: "a", to: "b", label: "x" }] } });
});
test("draw_diagram : erreurs claires pour un schéma mal formé", () => {
  const err = (args: unknown) => { const r = parseToolCall("draw_diagram", args); return r.ok ? "" : r.error; };
  expect(err({ id: "g", nodes: [] })).toMatch(/au moins un nœud/);
  expect(err({ id: "g", nodes: [{ id: "a", label: "A" }, { id: "a", label: "B" }] })).toMatch(/« a » en double/);
  expect(err({ id: "g", nodes: [{ id: "a", label: "A" }], edges: [{ from: "a", to: "z" }] })).toMatch(/nœud inconnu « z »/);
  expect(err({ id: "g", nodes: [{ id: "a", label: "A", shape: "star" }] })).toMatch(/shape/);
  expect(err({ id: "g", nodes: Array.from({ length: 21 }, (_, i) => ({ id: "n" + i, label: "x" })) })).toMatch(/20 nœuds au plus/);
});
