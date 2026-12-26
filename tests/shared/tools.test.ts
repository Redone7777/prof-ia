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
  expect(TOOL_DECLARATIONS.map((t) => t.name).sort()).toEqual(["draw_diagram","draw_mockup","draw_sequence","draw_tree","highlight","new_section","write_code","write_derivation","write_formula","write_step","write_text"]);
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
test("write_derivation : nœuds avec jugement, règle et prémisses", () => {
  const r = parseToolCall("write_derivation", { id: "d", nodes: [
    { id: "r", judgment: "\\Gamma \\vdash x\\,x : \\tau_2", rule: "App", premises: ["a", "b"] },
    { id: "a", judgment: "\\Gamma \\vdash x : \\tau_1 \\to \\tau_2", rule: "Var" },
    { id: "b", judgment: "\\Gamma \\vdash x : \\tau_1" },
  ] });
  expect(r).toEqual({ ok: true, command: { type: "write_derivation", id: "d", nodes: [
    { id: "r", judgment: "\\Gamma \\vdash x\\,x : \\tau_2", rule: "App", premises: ["a", "b"] },
    { id: "a", judgment: "\\Gamma \\vdash x : \\tau_1 \\to \\tau_2", rule: "Var", premises: [] },
    { id: "b", judgment: "\\Gamma \\vdash x : \\tau_1", premises: [] },
  ] } });
});
test("write_derivation : un vrai arbre (une seule racine, prémisses connues, pas de cycle)", () => {
  const err = (nodes: unknown) => { const r = parseToolCall("write_derivation", { id: "d", nodes }); return r.ok ? "" : r.error; };
  expect(err([])).toMatch(/au moins un jugement/);
  expect(err([{ id: "a", judgment: "A", premises: ["z"] }])).toMatch(/prémisse inconnue « z »/);
  expect(err([{ id: "a", judgment: "A" }, { id: "b", judgment: "B" }])).toMatch(/une seule conclusion finale/);
  expect(err([{ id: "a", judgment: "A", premises: ["b"] }, { id: "b", judgment: "B", premises: ["a"] }, { id: "c", judgment: "C", premises: ["a"] }])).toMatch(/plusieurs fois|cycle/);
  expect(err([{ id: "a", judgment: "A" }, { id: "a", judgment: "B" }])).toMatch(/« a » en double/);
  expect(err(Array.from({ length: 16 }, (_, i) => ({ id: "n" + i, judgment: "A", premises: i < 15 ? ["n" + (i + 1)] : [] })))).toMatch(/15 jugements au plus/);
});
test("draw_tree : nœuds avec étiquette et enfants, un vrai arbre", () => {
  const r = parseToolCall("draw_tree", { id: "ast", nodes: [{ id: "a", label: "+", children: ["b", "c"] }, { id: "b", label: "1" }, { id: "c", label: "2" }] });
  expect(r).toEqual({ ok: true, command: { type: "draw_tree", id: "ast", nodes: [
    { id: "a", label: "+", children: ["b", "c"] }, { id: "b", label: "1", children: [] }, { id: "c", label: "2", children: [] }] } });
  const err = (nodes: unknown) => { const x = parseToolCall("draw_tree", { id: "t", nodes }); return x.ok ? "" : x.error; };
  expect(err([])).toMatch(/au moins un nœud/);
  expect(err([{ id: "a", label: "A", children: ["z"] }])).toMatch(/enfant inconnu « z »/);
  expect(err([{ id: "a", label: "A" }, { id: "b", label: "B" }])).toMatch(/une seule racine/);
});
test("couleur de stylo facultative, surligner et couleur du marquage", () => {
  expect(parseToolCall("write_step", { id: "s", number: 1, text: "a", color: "blue" })).toEqual({ ok: true, command: { type: "write_step", id: "s", number: 1, text: "a", color: "blue" } });
  expect(parseToolCall("write_step", { id: "s", number: 1, text: "a" })).toEqual({ ok: true, command: { type: "write_step", id: "s", number: 1, text: "a" } });
  const bad = parseToolCall("write_text", { id: "t", text: "a", style: "note", color: "fuchsia" });
  expect(bad.ok ? "" : bad.error).toMatch(/color/);
  expect(parseToolCall("highlight", { target_id: "s", kind: "marker", color: "yellow" })).toEqual({ ok: true, command: { type: "highlight", targetId: "s", kind: "marker", color: "yellow" } });
  for (const name of ["write_step", "write_formula", "write_text", "draw_diagram", "draw_tree", "write_derivation", "highlight"]) {
    const decl = TOOL_DECLARATIONS.find((t) => t.name === name)!;
    expect((decl.parameters as any).properties.color, name).toBeDefined();
  }
});
test("draw_diagram : couleurs, zones et style des flèches", () => {
  const r = parseToolCall("draw_diagram", { id: "g", nodes: [{ id: "a", label: "A", color: "green", group: "LAN" }, { id: "b", label: "B" }], edges: [{ from: "a", to: "b", dashed: true, arrow: "none", color: "red" }] });
  expect(r).toMatchObject({ ok: true, command: { nodes: [{ color: "green", group: "LAN" }, {}], edges: [{ from: "a", to: "b", dashed: true, arrow: "none", color: "red" }] } });
  expect(parseToolCall("draw_diagram", { id: "g", nodes: [{ id: "a", label: "A", color: "rose" }] })).toMatchObject({ ok: false });
});
test("draw_sequence : acteurs et messages vérifiés", () => {
  const actors = [{ id: "c", label: "Client" }, { id: "s", label: "Serveur", color: "green" }];
  expect(parseToolCall("draw_sequence", { id: "q", actors, messages: [{ from: "c", to: "s", label: "SYN" }, { from: "s", to: "c", label: "ACK", dashed: true }] })).toEqual({ ok: true, command: {
    type: "draw_sequence", id: "q", actors, messages: [{ from: "c", to: "s", label: "SYN" }, { from: "s", to: "c", label: "ACK", dashed: true }] } });
  const err = (args: object) => { const r = parseToolCall("draw_sequence", { id: "q", actors, messages: [], ...args }); return r.ok ? "" : r.error; };
  expect(err({ actors: [] })).toMatch(/acteur/);
  expect(err({})).toBe(""); // les colonnes d'abord, les messages ensuite (vu en vrai)
  expect(err({ messages: Array(17).fill({ from: "c", to: "s", label: "x" }) })).toMatch(/16 messages/);
  expect(err({ messages: [{ from: "c", to: "z", label: "x" }] })).toMatch(/« z »/);
});
test("draw_diagram : nœuds personnages (bonhomme, femme, homme) acceptés", () => {
  const r = parseToolCall("draw_diagram", { id: "g", nodes: [{ id: "a", label: "Alice", shape: "woman" }, { id: "b", label: "Bob", shape: "man" }, { id: "t", label: "Thread", shape: "person" }], edges: [] });
  expect(r.ok && r.command.type === "draw_diagram" && r.command.nodes.map((n) => n.shape)).toEqual(["woman", "man", "person"]);
});
test("draw_mockup : maquette d'écran avec ses éléments, erreurs claires sinon", () => {
  const r = parseToolCall("draw_mockup", { id: "login", title: "Connexion", widgets: [{ kind: "input", label: "Email" }, { kind: "checkbox", label: "Rester connecté", on: true }, { kind: "button", label: "Entrer" }] });
  expect(r).toMatchObject({ ok: true, command: { type: "draw_mockup", id: "login", title: "Connexion", widgets: [{ kind: "input", label: "Email" }, { kind: "checkbox", label: "Rester connecté", on: true }, { kind: "button", label: "Entrer" }] } });
  expect(parseToolCall("draw_mockup", { id: "m", widgets: [] })).toMatchObject({ ok: false, error: expect.stringMatching(/au moins un élément/) });
  expect(parseToolCall("draw_mockup", { id: "m", widgets: [{ kind: "carrousel" }] })).toMatchObject({ ok: false, error: expect.stringMatching(/kind/) });
  expect(parseToolCall("draw_mockup", { id: "m", widgets: Array.from({ length: 13 }, () => ({ kind: "button", label: "A" })) })).toMatchObject({ ok: false, error: expect.stringMatching(/12/) });
});
test("highlight sur une ligne de code : line gardé, surligné au fluo par défaut", () => {
  expect(parseToolCall("highlight", { target_id: "code", line: 3, note: "prend 1 permis" }))
    .toEqual({ ok: true, command: { type: "highlight", targetId: "code", kind: "marker", line: 3, note: "prend 1 permis" } });
});
test("highlight : une ligne qui n'est pas un entier positif est refusée", () => {
  expect(parseToolCall("highlight", { target_id: "code", line: 0 }).ok).toBe(false);
  expect(parseToolCall("highlight", { target_id: "code", line: 1.5 }).ok).toBe(false);
});
