import { expect, test } from "vitest";
import { buildLiveConfig } from "../../shared/liveConfig.ts";
import { SYSTEM_PROMPT } from "../../shared/prompt.ts";

test("buildLiveConfig : transcriptions, langue et outils", () => {
  const c = buildLiveConfig();
  expect(c.inputAudioTranscription).toEqual({});
  expect(c.outputAudioTranscription).toEqual({});
  expect(c.speechConfig?.languageCode).toBe("fr-FR");
  expect((c.tools?.[0] as { functionDeclarations?: unknown[] }).functionDeclarations?.length).toBe(7);
});
test("le prompt impose la séparation oral / tableau", () => {
  expect(SYSTEM_PROMPT).toMatch(/jamais.*mot à mot/i);
  expect(SYSTEM_PROMPT).toMatch(/highlight/);
  expect(SYSTEM_PROMPT).toMatch(/avant/i);
});
