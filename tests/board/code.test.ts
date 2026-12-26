import { expect, test } from "vitest";
import { highlightCode, CODE_COLORS } from "../../src/board/code.ts";
import { renderCommand, FONT } from "../../src/board/render.ts";

/** Sorte de chaque mot non blanc d'une ligne : « mot:sorte ». */
const kinds = (code: string, language: string) =>
  highlightCode(code, language).map((line) => line.filter((t) => t.text.trim()).map((t) => `${t.text.trim()}:${t.kind}`));

test("Java : mots-clés, appels, types, commentaires, textes et nombres ont chacun leur couleur", () => {
  const [l1, l2, l3] = kinds('synchronized (verrou) {\n  while (n == 0) verrou.wait(); // attend\n  String s = "ok";', "java");
  expect(l1).toContain("synchronized:keyword");
  expect(l1.some((k) => k.includes("verrou") && k.endsWith(":plain"))).toBe(true);
  expect(l2).toEqual(expect.arrayContaining(["while:keyword", "0:number", "wait:call", "// attend:comment"]));
  expect(l3).toEqual(expect.arrayContaining(["String:type", '"ok":string']));
});
test("un commentaire sur plusieurs lignes reste un commentaire sur chaque ligne", () => {
  const lines = kinds("/* début\nsuite */ int x;", "c");
  expect(lines[0]).toEqual(["/* début:comment"]);
  expect(lines[1][0]).toBe("suite */:comment");
  expect(lines[1]).toContain("int:keyword");
});
test("Python : # pour les commentaires, def et None sont des mots-clés", () => {
  const [l1, l2] = kinds("def f(x):  # carré\n    return None", "python");
  expect(l1).toEqual(expect.arrayContaining(["def:keyword", "f:call", "# carré:comment"]));
  expect(l2).toContain("return:keyword");
  expect(l2).toContain("None:keyword");
});
test("SQL : mots-clés en majuscules ou en minuscules, commentaires avec --", () => {
  const [l1, l2] = kinds("SELECT nom FROM eleves where age > 18 -- adultes\nselect count(*) from t;", "sql");
  expect(l1).toEqual(expect.arrayContaining(["SELECT:keyword", "FROM:keyword", "where:keyword", "18:number", "-- adultes:comment"]));
  expect(l2).toContain("select:keyword");
});
test("le texte coloré redonne exactement le code, caractère par caractère", () => {
  const code = 'if (a < b) {\n\tprintf("%d\\n", a);\n}';
  expect(highlightCode(code, "c").map((l) => l.map((t) => t.text).join("")).join("\n")).toBe(code.replace(/\t/g, "    "));
});

const monoCtx = { measure: (s: string, size: number) => s.length * size * 0.6, columnWidth: 900 };
const texts = (r: Awaited<ReturnType<typeof renderCommand>>) => r.elements.filter((e: any) => e.type === "text") as any[];

test("au tableau, le code est en couleurs : un morceau par couleur, dans la police du code", async () => {
  const r = await renderCommand({ type: "write_code", id: "c", code: "while (ok) verrou.wait(); // attend", language: "java" }, monoCtx);
  const t = texts(r);
  expect(new Set(t.map((e) => e.strokeColor)).size).toBeGreaterThanOrEqual(3);
  expect(t.every((e) => e.fontFamily === FONT.ComicShanns)).toBe(true);
  expect(t.find((e) => e.text === "while").strokeColor).toBe(CODE_COLORS.keyword);
  expect(t.find((e) => e.text.startsWith("//")).strokeColor).toBe(CODE_COLORS.comment);
});
test("chaque morceau est à sa colonne : rien ne se chevauche, l'indentation est gardée", async () => {
  const r = await renderCommand({ type: "write_code", id: "c", code: "synchronized (v) {\n    v.wait();\n}", language: "java" }, monoCtx);
  const char = 18 * 0.6;
  const t = texts(r);
  const wait = t.find((e) => e.text === "wait");
  const v2 = t.filter((e) => e.text.startsWith("v")).at(-1);
  expect(v2.x - t[0].x).toBeCloseTo(4 * char, 3);
  expect(wait.x - t[0].x).toBeCloseTo(6 * char, 3);
  expect(wait.y).toBeGreaterThan(t[0].y);
});
test("une ligne trop longue est coupée, et ses morceaux gardent leurs couleurs", async () => {
  const long = `int resultat = calcul(${Array.from({ length: 30 }, (_, i) => `a${i}`).join(", ")}); // fin`;
  const r = await renderCommand({ type: "write_code", id: "c", code: long, language: "java" }, { ...monoCtx, columnWidth: 400 });
  const t = texts(r);
  expect(r.size.width).toBeLessThanOrEqual(400);
  expect(new Set(t.map((e) => e.y)).size).toBeGreaterThan(1);
  expect(t.find((e) => e.text === "int").strokeColor).toBe(CODE_COLORS.keyword);
  expect(t.find((e) => e.text.includes("fin")).strokeColor).toBe(CODE_COLORS.comment);
});
test("une ligne longue n'est pas écrite en tout petit : le code reste lisible, quitte à passer à la ligne", async () => {
  const long = `String message = String.format("Bonjour %s, tu as %d nouveaux messages et %d notifications", prenom, nbMessages, nbNotifications);`;
  const r = await renderCommand({ type: "write_code", id: "c", code: long, language: "java" }, { ...monoCtx, columnWidth: 1100 });
  expect(Math.min(...texts(r).map((e) => e.fontSize))).toBeGreaterThanOrEqual(15);
  expect(new Set(texts(r).map((e) => e.y)).size).toBeGreaterThan(1);
});
