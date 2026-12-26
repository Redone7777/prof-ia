import { afterEach, expect, test, vi } from "vitest";
import { brainLabel, fetchLesson } from "../../src/tutor/lessonApi.ts";

afterEach(() => vi.unstubAllGlobals());

test("l'appli sait quel cerveau a préparé la leçon", async () => {
  vi.stubGlobal("fetch", async () => new Response('[{"say":"A","draw":[]}]', { headers: { "X-Prof-Brain": "claude" } }));
  const brains: string[] = [];
  expect(await fetchLesson({ prompt: "?" }, new AbortController().signal, () => {}, (b) => brains.push(b))).toBe(1);
  expect(brains).toEqual(["claude"]);
});
test("nom du cerveau affiché : Claude ou Gemini, quel que soit le modèle", () => {
  expect(brainLabel("claude")).toBe("Claude");
  expect(brainLabel("gemini-3.8-flash")).toBe("Gemini");
  expect(brainLabel("")).toBe(null);
});
