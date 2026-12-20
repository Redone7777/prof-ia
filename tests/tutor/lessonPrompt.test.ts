import { expect, test } from "vitest";
import { buildLessonPrompt } from "../../src/tutor/lessonPrompt.ts";

const ask = (o: Partial<Parameters<typeof buildLessonPrompt>[0]>) => buildLessonPrompt({ question: "Et après ?", messages: [], board: [], remaining: [], said: "", hasImage: false, ...o });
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
test("la phrase que l'élève vient d'entendre est transmise, pour enchaîner sans se répéter", () => {
  const p = ask({ said: " Alors, voyons ça. " });
  expect(p).toContain("« Alors, voyons ça. »");
  expect(p.endsWith("Et après ?")).toBe(true);
  expect(ask({})).not.toContain("«");
});
