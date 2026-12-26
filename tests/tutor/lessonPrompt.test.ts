import { expect, test } from "vitest";
import { buildLessonPrompt } from "../../src/tutor/lessonPrompt.ts";

const build = (o: Partial<Parameters<typeof buildLessonPrompt>[0]>) => buildLessonPrompt({ question: "Et après ?", messages: [], board: [], remaining: [], hasImage: false, ...o });
/** Ce que lit un cerveau qui ne garde rien d'une question à l'autre (Gemini) : la conversation, puis le reste. */
const ask = (o: Partial<Parameters<typeof buildLessonPrompt>[0]>) => { const r = build(o); return r.history ? `${r.history}\n\n${r.prompt}` : r.prompt; };
test("question : conversation, tableau et suite prévue sont transmis", () => {
  const p = ask({
    messages: [{ role: "user", text: "C'est quoi LTL ?" }, { role: "prof", text: "La logique temporelle linéaire…" }],
    board: ["title : titre : LTL"],
    remaining: ["On passe à l'opérateur futur."],
  });
  for (const t of ["Élève : C'est quoi LTL ?", "Prof : La logique temporelle linéaire…", "title : titre : LTL", "On passe à l'opérateur futur.", "Et après ?"]) expect(p).toContain(t);
});
test("première question : tableau vide signalé, pas de suite prévue", () => {
  const p = ask({});
  expect(p).toMatch(/tableau est vide/i);
  expect(p).not.toMatch(/pas encore dit/i);
});
test("seuls les derniers échanges sont gardés si la conversation est longue", () => {
  const p = ask({ messages: Array.from({ length: 100 }, (_, i) => ({ role: "user" as const, text: `message ${i} ` + "x".repeat(200) })) });
  expect(p).toContain("message 99");
  expect(p).not.toContain("message 0 ");
  expect(p.length).toBeLessThan(8000);
});
test("les photos envoyées sont signalées", () => {
  expect(ask({ messages: [{ role: "user", text: "Résous-le", image: "data:x" }] })).toContain("Élève : (photo envoyée) Résous-le");
  expect(ask({ hasImage: true })).toMatch(/image jointe/i);
});
test("rappel juste avant la question : la réponse s'écrit aussi au tableau, même pour réexpliquer", () => {
  const p = ask({ board: ["tree-1 : arbre"] });
  expect(p).toMatch(/au tableau[^\n]*même si[^\n]*déjà/);
  expect(p.endsWith("Et après ?")).toBe(true);
});

test("ce que l'élève a écrit ou dessiné lui-même est transmis, avec l'image du tableau", () => {
  const p = ask({ student: ["texte : x = 3 ?", "dessins : 1 rectangle"], hasBoardImage: true });
  expect(p).toContain("x = 3 ?");
  expect(p).toMatch(/l'élève a (écrit|dessiné)[^\n]*lui-même/i);
  expect(p).toMatch(/image du tableau/i);
  expect(ask({})).not.toMatch(/lui-même/);
});

test("la conversation est à part : un cerveau qui s'en souvient déjà (session Claude) ne la reçoit pas deux fois", () => {
  const r = build({ messages: [{ role: "user", text: "C'est quoi LTL ?" }], board: ["title : titre : LTL"] });
  expect(r.history).toContain("Élève : C'est quoi LTL ?");
  expect(r.prompt).not.toContain("C'est quoi LTL ?");
  expect(r.prompt).toContain("title : titre : LTL");
  expect(build({}).history).toBe("");
});
test("message corrigé : le cerveau sait qu'il doit oublier l'ancienne version et ce qui a suivi", () => {
  const p = build({ question: "les sémaphores", corrected: "l'instruction for" }).prompt;
  expect(p).toContain("« l'instruction for »");
  expect(p).toMatch(/corrigé/);
  expect(p).toMatch(/Ne tiens plus compte/);
});
test("sans correction, rien n'est signalé", () => {
  expect(build({}).prompt).not.toMatch(/corrigé/);
});
