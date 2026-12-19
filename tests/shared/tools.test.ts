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
test("mermaid vide → erreur", () => { expect(parseToolCall("draw_diagram", { id: "g", mermaid: "  " }).ok).toBe(false); });
test("style invalide → erreur", () => { expect(parseToolCall("write_text", { id: "t", text: "x", style: "big" }).ok).toBe(false); });
test("write_code valide", () => {
  expect(parseToolCall("write_code", { id: "c", code: "print(1)", language: "python" }))
    .toEqual({ ok: true, command: { type: "write_code", id: "c", code: "print(1)", language: "python" } });
});
test("clear_board sans argument", () => { expect(parseToolCall("clear_board", undefined)).toEqual({ ok: true, command: { type: "clear_board" } }); });
test("chaque outil déclaré est non bloquant", () => {
  expect(TOOL_DECLARATIONS.map((t) => t.name).sort()).toEqual(["clear_board","draw_diagram","highlight","write_code","write_formula","write_step","write_text"]);
  for (const t of TOOL_DECLARATIONS) expect(t.behavior).toBe(Behavior.NON_BLOCKING);
});
