import { expect, test } from "vitest";
import { renderCommand, renderHighlight, splitTex, FONT, PEN, MARKER, ACCENT } from "../../src/board/render.ts";

const ctx = { measure: (s: string, size: number) => s.length * size * 0.5, columnWidth: 560 };

test("write_step : texte coupé à la largeur de colonne", async () => {
  const r = await renderCommand({ type: "write_step", id: "s", number: 1, text: "mot ".repeat(80) }, ctx);
  expect(r.size.width).toBeLessThanOrEqual(560);
  expect(r.size.height).toBeGreaterThan(28 * 3);
});
test("write_step avec une formule impossible à écrire à la main → image SVG", async () => {
  const r = await renderCommand({ type: "write_step", id: "s", number: 2, text: "Somme : $\\binom{n}{k} = \\frac{n!}{k!(n-k)!}$" }, ctx);
  expect(r.files).toHaveLength(1);
  expect(r.elements.some((e) => e.type === "image")).toBe(true);
});
test("write_formula → une image et son fichier", async () => {
  const r = await renderCommand({ type: "write_formula", id: "f", latex: "x^2" }, ctx);
  expect(r.files[0].mimeType).toBe("image/svg+xml");
  expect(r.elements).toHaveLength(1);
});
test("un schéma reste dans la colonne, calé en haut à gauche", async () => {
  const nodes = Array.from({ length: 8 }, (_, i) => ({ id: "n" + i, label: "Nœud numéro " + i, shape: "box" as const }));
  const r = await renderCommand({ type: "draw_diagram", id: "g", direction: "TD", nodes: [{ id: "r", label: "Racine", shape: "box" }, ...nodes], edges: nodes.map((n) => ({ from: "r", to: n.id })) }, ctx);
  expect(r.size.width).toBeLessThanOrEqual(560);
  expect(Math.min(...r.elements.map((e: any) => e.x))).toBeGreaterThanOrEqual(0);
});
test("splitTex sépare texte et maths", () => {
  expect(splitTex("a $x$ b")).toEqual("\\text{a }x\\text{ b}");
  expect(splitTex("rien")).toBeNull();
});
test("renderHighlight circle englobe la cible", () => {
  const [e] = renderHighlight("circle", { x: 100, y: 100, width: 200, height: 40 }) as any[];
  expect(e.type).toBe("ellipse");
  expect(e.x).toBeLessThan(100);
  expect(e.x + e.width).toBeGreaterThan(300);
});
test("renderHighlight underline passe sous la cible", () => {
  const [e] = renderHighlight("underline", { x: 100, y: 100, width: 200, height: 40 }) as any[];
  expect(e.y).toBeGreaterThan(140);
});

test("une étape avec des maths courantes s'écrit à la main, comme les autres étapes", async () => {
  const r = await renderCommand({ type: "write_step", id: "s", number: 3, text: "Les solutions sont $x_1 = \\frac{8-4}{4} = 1$ et $x_2 = \\frac{8+4}{4} = 3$ donc $S = \\{1; 3\\}$" }, ctx);
  expect(r.files).toHaveLength(0);
  const text = r.elements.find((e: any) => e.type === "text" && e.text.length > 2) as any;
  expect(text.fontFamily).toBe(FONT.Excalifont);
  expect(text.text.replace(/\n/g, " ")).toContain("x₁ = (8-4)/4 = 1");
  expect(r.size.width).toBeLessThanOrEqual(560);
});
test("une formule plus large que la colonne est réduite", async () => {
  const r = await renderCommand({ type: "write_formula", id: "f", latex: "a+b+c+d+e+f+g+h+i+j+k+l+m+n+o+p+q+r+s+t+u+v+w+x+y+z+a+b+c+d+e+f+g+h" }, ctx);
  expect(r.size.width).toBeLessThanOrEqual(560);
  expect((r.elements[0] as any).width).toBeLessThanOrEqual(560);
});
test("une formule garde la taille naturelle de son SVG (pour l'écrire progressivement)", async () => {
  const r = await renderCommand({ type: "write_formula", id: "f", latex: "x^2" }, ctx);
  const img = r.elements.find((e: any) => e.type === "image") as any;
  expect(img.customData.natural[0]).toBeGreaterThanOrEqual(img.width);
  expect(img.customData.natural[1]).toBeGreaterThanOrEqual(img.height);
});
test("une étape avec du TeX sans $ est écrite en symboles, pas en commandes brutes", async () => {
  const r = await renderCommand({ type: "write_step", id: "s", number: 1, text: "t_0 \\rightarrow t_1" }, ctx);
  const t = r.elements.find((e: any) => e.type === "text" && e.text.includes("t")) as any;
  expect(t.text).toBe("t₀ → t₁");
});
test("pastille d'étape : un cercle et un numéro séparé (pas de label qui agrandit le cercle)", async () => {
  const r = await renderCommand({ type: "write_step", id: "s", number: 12, text: "a" }, ctx);
  const badge = r.elements.find((e: any) => e.type === "ellipse") as any;
  expect(badge.label).toBeUndefined();
  expect(badge.width).toBe(badge.height);
  const num = r.elements.find((e: any) => e.type === "text" && e.text === "12") as any;
  expect(num).toBeDefined();
  expect(num.x + ctx.measure("12", num.fontSize) / 2).toBeCloseTo(badge.x + badge.width / 2, 0);
});
test("une étape dont le TeX est simple est écrite entièrement à la main", async () => {
  const r = await renderCommand({ type: "write_step", id: "s", number: 1, text: "Opérateurs : $\\square$ (toujours), $\\lozenge$ (finalement)" }, ctx);
  expect(r.elements.some((e: any) => e.type === "image")).toBe(false);
  const t = r.elements.find((e: any) => e.type === "text" && e.text.startsWith("Op")) as any;
  expect(t.text.replace(/\n/g, " ")).toBe("Opérateurs : □ (toujours), ◊ (finalement)");
});
test("une étape avec une vraie formule (coefficient binomial) reste rendue en formule", async () => {
  const r = await renderCommand({ type: "write_step", id: "s", number: 1, text: "On a $\\binom{n}{k}$" }, ctx);
  expect(r.elements.some((e: any) => e.type === "image")).toBe(true);
});
test("l'étape \\diamondsuit vue en vrai reste écrite à la main, comme les autres", async () => {
  const r = await renderCommand({ type: "write_step", id: "s", number: 2, text: "$\\diamondsuit p$ : $p$ vrai un jour (futur)" }, ctx);
  expect(r.elements.some((e: any) => e.type === "image")).toBe(false);
});
test("étape et texte écrits à la main : ∞ et ≠ remplacés par leurs sosies lisibles", async () => {
  const step = await renderCommand({ type: "write_step", id: "s", number: 1, text: "$L_1 \\implies L_0$ : $\\infty \\neq 0$" }, ctx);
  expect(step.elements.map((e: any) => e.text).join(" ")).toContain("ꝏ ≭ 0");
  const note = await renderCommand({ type: "write_text", id: "n", text: "x → +∞", style: "note" }, ctx);
  expect((note.elements[0] as any).text).toBe("x → +ꝏ");
});
test("write_derivation : jugements écrits à la main, barres en traits, règles à droite, réduit à la colonne", async () => {
  const r = await renderCommand({ type: "write_derivation", id: "d", nodes: [
    { id: "r", judgment: "\\Gamma \\vdash f\\,(g\\,1) : \\tau_3", rule: "App", premises: ["a", "b"] },
    { id: "a", judgment: "\\Gamma \\vdash f : \\tau_2 \\to \\tau_3 \\to \\tau_4 \\to \\tau_5 \\to \\tau_6", rule: "Var", premises: [] },
    { id: "b", judgment: "\\Gamma \\vdash g\\,1 : \\tau_2 \\to \\tau_3 \\to \\tau_4 \\to \\tau_5", premises: [] },
  ] }, ctx);
  expect(r.elements.filter((e: any) => e.type === "image")).toHaveLength(0);
  expect(r.elements.filter((e: any) => e.type === "line")).toHaveLength(2);
  const texts = r.elements.filter((e: any) => e.type === "text").map((e: any) => e.text);
  expect(texts).toContain("Γ ⊢ f (g 1) : τ₃");
  expect(texts).toEqual(expect.arrayContaining(["App", "Var"]));
  expect(r.size.width).toBeLessThanOrEqual(ctx.columnWidth);
});
test("write_derivation : un jugement impossible à écrire en symboles reste en formule", async () => {
  const r = await renderCommand({ type: "write_derivation", id: "d", nodes: [{ id: "r", judgment: "\\vdash \\binom{a}{b} : num", rule: "Div", premises: [] }] }, ctx);
  expect(r.elements.filter((e: any) => e.type === "image")).toHaveLength(1);
  expect(r.files).toHaveLength(1);
});
test("draw_tree : arbre syntaxique écrit à la main, traits sans flèche du parent vers chaque enfant", async () => {
  const r = await renderCommand({ type: "draw_tree", id: "ast", nodes: [
    { id: "let", label: "let", children: ["x", "v", "body"] },
    { id: "x", label: "x", children: [] },
    { id: "v", label: '"hello"', children: [] },
    { id: "body", label: "^", children: ["x2", "x3"] },
    { id: "x2", label: "x", children: [] },
    { id: "x3", label: "x", children: [] },
  ] }, ctx);
  expect(r.elements.filter((e: any) => e.type === "text").map((e: any) => e.text).sort()).toEqual(['"hello"', "^", "let", "x", "x", "x"]);
  const lines = r.elements.filter((e: any) => e.type === "line" || e.type === "arrow");
  expect(lines).toHaveLength(5);
  expect(lines.every((l: any) => l.type === "line")).toBe(true);
});
test("couleur de stylo : étape (pastille comprise), formule, schéma et arbre dans la couleur choisie", async () => {
  const blue = PEN.blue;
  const step = await renderCommand({ type: "write_step", id: "s", number: 1, text: "a = 2", color: "blue" }, ctx);
  expect(step.elements.every((e: any) => e.strokeColor === blue)).toBe(true);
  const f = await renderCommand({ type: "write_formula", id: "f", latex: "x^2", color: "red" }, ctx);
  const svg = decodeURIComponent(escape(atob(String((f.files[0] as any).dataURL).split(",")[1])));
  expect(svg).toContain(PEN.red);
  expect(svg).not.toContain("currentColor");
  const tree = await renderCommand({ type: "draw_tree", id: "t", color: "green", nodes: [{ id: "a", label: "+", children: ["b"] }, { id: "b", label: "1", children: [] }] }, ctx);
  expect(tree.elements.every((e: any) => e.strokeColor === PEN.green)).toBe(true);
});
test("sans couleur : le noir habituel (et l'orange des notes)", async () => {
  const step = await renderCommand({ type: "write_step", id: "s", number: 1, text: "a = 2" }, ctx);
  expect(step.elements.every((e: any) => e.strokeColor === PEN.black)).toBe(true);
});
test("surligner : rectangle de fluo sans contour autour de la cible ; les autres marques dans la couleur choisie", () => {
  const box = { x: 100, y: 50, width: 200, height: 40 };
  const [m] = renderHighlight("marker", box, "green") as any[];
  expect(m.type).toBe("rectangle");
  expect(m.strokeColor).toBe("transparent");
  expect(m.backgroundColor).toBe(MARKER.green);
  expect(m.x).toBeLessThan(box.x);
  expect(m.x + m.width).toBeGreaterThan(box.x + box.width);
  expect((renderHighlight("marker", box) as any[])[0].backgroundColor).toBe(MARKER.yellow);
  expect((renderHighlight("underline", box, "blue") as any[])[0].strokeColor).toBe(PEN.blue);
  expect((renderHighlight("circle", box) as any[])[0].strokeColor).toBe(ACCENT);
});
/** Bord droit réel d'un élément : texte mesuré, trait d'après ses points. */
const rightEdge = (e: any) => e.x + (e.points ? Math.max(...e.points.map((p: number[]) => p[0])) : e.type === "text" ? ctx.measure(e.text, e.fontSize) : e.width);
test("un grand arbre de dérivation tient vraiment dans la colonne, textes et règles compris, sans chevauchement", async () => {
  const leaf = (id: string) => ({ id, judgment: `\\Gamma, x : num \\vdash ${id}${id}${id}${id}${id}${id} : num \\to num`, rule: "Var", premises: [] });
  const r = await renderCommand({ type: "write_derivation", id: "d", nodes: [{ id: "r", judgment: "r", rule: "App", premises: ["a", "b", "c", "e"] }, ...["a", "b", "c", "e"].map(leaf)] }, ctx);
  expect(Math.max(...r.elements.map(rightEdge))).toBeLessThanOrEqual(ctx.columnWidth + 0.5);
  const row = r.elements.filter((e: any) => e.type === "text" && e.text.includes("⊢")).sort((p: any, q: any) => p.x - q.x) as any[];
  expect(row).toHaveLength(4);
  for (let i = 1; i < row.length; i++) expect(row[i].x).toBeGreaterThan(rightEdge(row[i - 1]));
});
test("un arbre syntaxique large tient dans la colonne et annonce sa vraie largeur", async () => {
  const kids = Array.from({ length: 12 }, (_, i) => `expression${i}`);
  const r = await renderCommand({ type: "draw_tree", id: "t", nodes: [{ id: "r", label: "e", children: kids }, ...kids.map((k) => ({ id: k, label: k, children: [] }))] }, ctx);
  const right = Math.max(...r.elements.map(rightEdge));
  expect(right).toBeLessThanOrEqual(ctx.columnWidth + 0.5);
  expect(r.size.width).toBeGreaterThanOrEqual(Math.floor(right));
});
const texts = (r: { elements: any[] }) => r.elements.filter((e) => e.type === "text");
test("une étape un peu trop longue rétrécit pour rester sur une ligne", async () => {
  const r = await renderCommand({ type: "write_step", id: "s", number: 1, text: "a".repeat(20) + " " + "b".repeat(22) }, ctx); // 602 px à 28
  const t = texts(r).at(-1)!;
  expect(t.text).not.toContain("\n");
  expect(t.fontSize).toBeLessThan(28);
  expect(t.fontSize).toBeGreaterThanOrEqual(20);
  expect(r.size.width).toBeLessThanOrEqual(560);
});
test("une étape courte garde sa taille ; une étape vraiment longue aussi, sur plusieurs lignes", async () => {
  for (const text of ["court", "mot ".repeat(40).trim()]) {
    expect(texts(await renderCommand({ type: "write_step", id: "s", number: 1, text }, ctx)).at(-1)!.fontSize).toBe(28);
  }
});
test("le cadre du code est mesuré avec la police du code", async () => {
  const measure = (s: string, size: number, font?: number) => s.length * size * (font === FONT.ComicShanns ? 0.55 : 0.4);
  const r = await renderCommand({ type: "write_code", id: "c", code: 'let x = "hello" in x^x', language: "ocaml" }, { ...ctx, measure });
  expect((r.elements[0] as any).width).toBeCloseTo(22 * 18 * 0.55 + 28, 3);
});
test("texte centré d'un échange : donné à Excalidraw par son milieu, entre les deux colonnes", async () => {
  const r = await renderCommand({ type: "draw_sequence", id: "s", actors: [{ id: "c", label: "Client" }, { id: "s", label: "Serveur" }], messages: [{ from: "c", to: "s", label: "SYN" }] }, ctx);
  const arrow = r.elements.find((e) => e.type === "arrow")!;
  expect(texts(r)[0].x).toBeCloseTo(arrow.x + arrow.points[1][0] / 2, 3);
});
