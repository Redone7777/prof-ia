import { expect, test } from "vitest";
import { buildLiveConfig } from "../../shared/liveConfig.ts";
import { SYSTEM_PROMPT } from "../../shared/prompt.ts";

test("buildLiveConfig : transcriptions, langue et outils", () => {
  const c = buildLiveConfig();
  expect(c.inputAudioTranscription).toEqual({});
  expect(c.outputAudioTranscription).toEqual({});
  expect(c.speechConfig?.languageCode).toBe("fr-FR");
  expect((c.tools?.[0] as { functionDeclarations?: unknown[] }).functionDeclarations?.length).toBe(9);
});
test("le prompt impose la séparation oral / tableau", () => {
  expect(SYSTEM_PROMPT).toMatch(/jamais.*mot à mot/i);
  expect(SYSTEM_PROMPT).toMatch(/highlight/);
  expect(SYSTEM_PROMPT).toMatch(/avant/i);
});
test("le prompt impose un débit posé et des formules dites en français parlé", () => {
  expect(SYSTEM_PROMPT).toMatch(/lentement/i);
  expect(SYSTEM_PROMPT).toMatch(/au carré/);
  expect(SYSTEM_PROMPT).toMatch(/jamais de symboles/i);
});
test("le prompt impose les délimiteurs $…$ pour le TeX", () => {
  expect(SYSTEM_PROMPT).toMatch(/toujours entre \$…\$/i);
});
test("le prompt impose d'écrire régulièrement, y compris pour une notion et pour un exemple demandé", () => {
  expect(SYSTEM_PROMPT).toMatch(/une ou deux phrases au maximum/);
  expect(SYSTEM_PROMPT).toMatch(/huit secondes/);
  expect(SYSTEM_PROMPT).not.toMatch(/deux ou trois phrases/);
  expect(SYSTEM_PROMPT).toMatch(/notion/i);
  expect(SYSTEM_PROMPT).toMatch(/exemple.*au tableau/i);
  expect(SYSTEM_PROMPT).not.toMatch(/ne reçoit que/);
});
test("le prompt fait aller au bout de l'explication et finir par une seule question", () => {
  expect(SYSTEM_PROMPT).toMatch(/jusqu'au bout/);
  expect(SYSTEM_PROMPT).toMatch(/Termine toujours ton tour par une question/);
  expect(SYSTEM_PROMPT).not.toMatch(/pose-lui parfois|Pose parfois une petite question/);
});
test("le prompt pousse à dessiner un schéma, et à ne jamais l'annoncer sans appeler l'outil", () => {
  expect(SYSTEM_PROMPT).toMatch(/réseau de Petri/i);
  expect(SYSTEM_PROMPT).toMatch(/Ne dis jamais « je te dessine »/);
  expect(SYSTEM_PROMPT).not.toMatch(/Mermaid/);
});
test("le prompt dit quand utiliser l'arbre de dérivation et l'arbre syntaxique", () => {
  expect(SYSTEM_PROMPT).toMatch(/write_derivation/);
  expect(SYSTEM_PROMPT).toMatch(/draw_tree/);
  expect(SYSTEM_PROMPT).toMatch(/AST/);
});
test("le prompt encourage les couleurs et la mise en valeur (surligner, entourer, souligner) avec mesure", () => {
  expect(SYSTEM_PROMPT).toMatch(/couleurs?/);
  expect(SYSTEM_PROMPT).toMatch(/marker/);
  expect(SYSTEM_PROMPT).toMatch(/surligne/);
});
test("le prompt : un outil s'appelle vraiment, du code va dans write_code, « arrête » arrête", () => {
  expect(SYSTEM_PROMPT).toMatch(/appel de fonction/i);
  expect(SYSTEM_PROMPT).toMatch(/jamais (dire|prononcer) le nom d'un outil/i);
  expect(SYSTEM_PROMPT).toMatch(/SQL[^\n]*write_code/);
  expect(SYSTEM_PROMPT).toMatch(/« arrête »/);
});
test("le prof réfléchit avant de parler : niveau pris en charge par gemini-live-1, outils tous asynchrones", () => {
  const c = buildLiveConfig();
  expect(c.thinkingConfig).toEqual({ thinkingLevel: "MEDIUM" }); // thinkingBudget et XHIGH sont rejetés par ce modèle
  for (const f of (c.tools as any)[0].functionDeclarations) expect(f.behavior).toBe("NON_BLOCKING"); // obligatoire dès LOW
});
