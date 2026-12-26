import { expect, test } from "vitest";
import { checkCommand } from "../../src/tutor/toolGate.ts";

const known = new Set(["step-1"]);

test("highlight vers un élément connu → accepté", () => {
  expect(checkCommand({ type: "highlight", targetId: "step-1", kind: "circle" }, known)).toBeNull();
});
test("highlight vers un élément inconnu → erreur qui liste les ids", () => {
  const err = checkCommand({ type: "highlight", targetId: "step-9", kind: "circle" }, known);
  expect(err).toContain("step-9");
  expect(err).toContain("step-1");
});
test("formule TeX invalide → erreur", () => {
  expect(checkCommand({ type: "write_formula", id: "f", latex: "\\frac{" }, known)).toMatch(/TeX/);
});
test("étape avec TeX invalide → erreur", () => {
  expect(checkCommand({ type: "write_step", id: "s", number: 1, text: "Δ = $\\frac{$" }, known)).toMatch(/TeX/);
});
test("étape texte simple → acceptée", () => {
  expect(checkCommand({ type: "write_step", id: "s", number: 1, text: "a = 2" }, known)).toBeNull();
});
test("une étape avec une commande inconnue hors $ et invalide est refusée", () => {
  const r = checkCommand({ type: "write_step", id: "s", number: 1, text: "voir \\fooBar{x" }, new Set());
  expect(r).toMatch(/TeX invalide/);
});
test("vérificateur : un titre contenant une vraie formule est refusé", () => {
  expect(checkCommand({ type: "write_text", id: "t", text: "Aire $\\binom{a}{b}$", style: "title" }, new Set())).toMatch(/write_formula/);
});
test("vérificateur : une commande TeX inconnue dans un texte est refusée", () => {
  expect(checkCommand({ type: "write_text", id: "t", text: "voir \\fooBar", style: "note" }, new Set())).toMatch(/\\fooBar/);
});
test("vérificateur : un titre ou une note convertibles à la main passent", () => {
  expect(checkCommand({ type: "write_text", id: "t", text: "Résoudre $x^2 = 4$", style: "title" }, new Set())).toBeNull();
  expect(checkCommand({ type: "write_text", id: "t", text: "LTL : \\Box p", style: "keyword" }, new Set())).toBeNull();
});
test("vérificateur : une étape trop longue est refusée", () => {
  expect(checkCommand({ type: "write_step", id: "s", number: 1, text: "a".repeat(161) }, new Set())).toMatch(/trop long.*161.*160/);
  expect(checkCommand({ type: "write_step", id: "s", number: 1, text: "a".repeat(160) }, new Set())).toBeNull();
});
test("vérificateur : titre, mot-clé et note trop longs sont refusés", () => {
  expect(checkCommand({ type: "write_text", id: "t", text: "a".repeat(91), style: "title" }, new Set())).toMatch(/trop long/);
  expect(checkCommand({ type: "write_text", id: "t", text: "a".repeat(81), style: "keyword" }, new Set())).toMatch(/trop long/);
  expect(checkCommand({ type: "highlight", targetId: "s", kind: "circle", note: "a".repeat(161) }, new Set(["s"]))).toMatch(/trop long/);
});
test("vérificateur : un code de plus de 24 lignes est refusé", () => {
  expect(checkCommand({ type: "write_code", id: "c", code: "x\n".repeat(25).trim(), language: "python" }, new Set())).toMatch(/trop long/);
  expect(checkCommand({ type: "write_code", id: "c", code: "x\n".repeat(24).trim(), language: "python" }, new Set())).toBeNull();
});
test("schéma : étiquette trop longue ou TeX resté brut → refus expliqué", () => {
  const d = (label: string) => checkCommand({ type: "draw_diagram", id: "g", direction: "LR", nodes: [{ id: "a", label, shape: "box" }], edges: [] }, new Set());
  expect(d("Place P1")).toBeNull();
  expect(d("x".repeat(61))).toMatch(/trop longue/);
  expect(d("$\\binom{a}{b}$")).toMatch(/TeX/);
});
test("arbre de dérivation : TeX invalide ou nom de règle trop long → refus qui nomme le jugement", () => {
  const d = (judgment: string, rule = "App") => checkCommand({ type: "write_derivation", id: "d", nodes: [{ id: "r", judgment, rule, premises: [] }] }, new Set());
  expect(d("\\Gamma \\vdash x : \\tau")).toBeNull();
  expect(d("\\Gamma \\vdash \\frac{x")).toMatch(/jugement « r »/);
  expect(d("x", "Une règle bien trop longue")).toMatch(/nom de règle/);
});
test("arbre syntaxique : étiquette trop longue ou TeX brut → refus", () => {
  const t = (label: string) => checkCommand({ type: "draw_tree", id: "t", nodes: [{ id: "a", label, children: [] }] }, new Set());
  expect(t("let")).toBeNull();
  expect(t("x".repeat(61))).toMatch(/trop longue/);
  expect(t("$\\binom{a}{b}$")).toMatch(/TeX/);
});
test("du code dans une formule est refusé et renvoyé vers write_code", () => {
  for (const latex of ["CREATE INDEX idx_user ON users(email);", "SELECT nom FROM users", "user_id = 3"])
    expect(checkCommand({ type: "write_formula", id: "f", latex }, known)).toMatch(/write_code/);
  expect(checkCommand({ type: "write_step", id: "s", number: 1, text: "Créer : $CREATE INDEX idx_user$" }, known)).toMatch(/write_code/);
});
test("les vraies formules passent toujours", () => {
  for (const latex of ["x = \\frac{4 \\pm 2}{2}", "v_{max} = 3", "\\text{prix total} = 3x", "\\mathrm{aire du disque} = \\pi r^2", "\\sin x + \\cos y", "\\begin{array}{ccc} a & b & c \\end{array}", "ab + cd = abc", "\\Gamma \\vdash \\operatorname{let} x", "\\log_{10} x"])
    expect(checkCommand({ type: "write_formula", id: "f", latex }, known)).toBeNull();
});
test("une définition un peu longue passe (vu en vrai : refusée à 51 caractères, donc perdue)", () => {
  expect(checkCommand({ type: "write_text", id: "def", text: "Index : structure triée à part → adresse des lignes", style: "keyword" }, new Set())).toBeNull();
});
test("échanges : étiquette trop longue ou en TeX → refus expliqué", () => {
  const d = (label: string) => checkCommand({ type: "draw_sequence", id: "s", actors: [{ id: "a", label: "A" }], messages: [{ from: "a", to: "a", label }] }, new Set());
  expect(d("SYN (seq=x)")).toBeNull();
  expect(d("x".repeat(61))).toMatch(/trop longue/);
});
test("maquette : textes trop longs ou en TeX refusés, avec la raison", () => {
  const m = (label: string, title?: string) => checkCommand({ type: "draw_mockup", id: "m", ...(title ? { title } : {}), widgets: [{ kind: "button", label }] }, new Set());
  expect(m("Se connecter", "Connexion")).toBeNull();
  expect(m("x".repeat(60))).toMatch(/trop long/);
  expect(m("$\\frac{a}{b}$")).toMatch(/TeX/);
  expect(m("OK", "t".repeat(60))).toMatch(/titre/);
});
