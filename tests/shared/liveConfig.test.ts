import { expect, test } from "vitest";
import { buildLiveConfig } from "../../shared/liveConfig.ts";
import { parseToolCall } from "../../shared/tools.ts";
import { BRAIN_PROMPT, VOICE_PROMPT } from "../../shared/prompt.ts";

test("buildLiveConfig : transcriptions, langue, aucun outil", () => {
  const c = buildLiveConfig();
  expect(c.inputAudioTranscription).toBeDefined();
  expect(c.outputAudioTranscription).toEqual({});
  expect(c.speechConfig?.languageCode).toBe("fr-FR");
  expect(c.tools).toBeUndefined(); // la voix ne dessine pas : elle ne peut plus réciter d'outils
});
test("le prompt impose la séparation oral / tableau", () => {
  expect(BRAIN_PROMPT).toMatch(/jamais.*mot à mot/i);
  expect(BRAIN_PROMPT).toMatch(/highlight/);
});
test("le prompt impose un débit posé et des formules dites en français parlé", () => {
  expect(VOICE_PROMPT).toMatch(/lentement/i);
  expect(BRAIN_PROMPT).toMatch(/au carré/);
  expect(BRAIN_PROMPT).toMatch(/jamais de symboles/i);
});
test("le prompt impose les délimiteurs $…$ pour le TeX", () => {
  expect(BRAIN_PROMPT).toMatch(/toujours entre \$…\$/i);
});
test("le prompt impose d'écrire régulièrement, y compris pour une notion et pour un exemple demandé", () => {
  expect(BRAIN_PROMPT).toMatch(/une phrase courte, deux au plus/);
  expect(BRAIN_PROMPT).not.toMatch(/deux ou trois phrases/);
  expect(BRAIN_PROMPT).toMatch(/notion/i);
  expect(BRAIN_PROMPT).toMatch(/exemple.*au tableau/i);
  expect(BRAIN_PROMPT).not.toMatch(/ne reçoit que/);
});
test("une seule idée par réponse, expliquée en entier : pas tout le chapitre d'un coup, la suite est proposée à la fin", () => {
  expect(BRAIN_PROMPT).toMatch(/Une seule idée par réponse/);
  expect(BRAIN_PROMPT).toMatch(/jusqu'au bout de cette idée/);
  expect(BRAIN_PROMPT).not.toMatch(/six à douze/);
  expect(BRAIN_PROMPT).toMatch(/trois à cinq temps/);
  expect(BRAIN_PROMPT).toMatch(/vingtaine de mots/);
  expect(BRAIN_PROMPT).not.toMatch(/construis une fiche élément par élément/);
});
test("le prompt fait aller au bout de l'explication et finir par une seule question", () => {
  expect(BRAIN_PROMPT).toMatch(/jusqu'au bout/);
  expect(BRAIN_PROMPT).toMatch(/Termine toujours par une question/);
  expect(BRAIN_PROMPT).not.toMatch(/pose-lui parfois|Pose parfois une petite question/);
});
test("le prompt pousse à dessiner un schéma, et à ne jamais l'annoncer sans le dessiner", () => {
  expect(BRAIN_PROMPT).toMatch(/réseau de Petri/i);
  expect(BRAIN_PROMPT).toMatch(/jamais « tu vois sur le schéma »/i);
  expect(BRAIN_PROMPT).not.toMatch(/Mermaid/);
});
test("le prompt dit quand utiliser l'arbre de dérivation et l'arbre syntaxique", () => {
  expect(BRAIN_PROMPT).toMatch(/write_derivation/);
  expect(BRAIN_PROMPT).toMatch(/draw_tree/);
  expect(BRAIN_PROMPT).toMatch(/AST/);
});
test("le prompt encourage les couleurs et la mise en valeur (surligner, entourer, souligner) avec mesure", () => {
  expect(BRAIN_PROMPT).toMatch(/couleurs?/);
  expect(BRAIN_PROMPT).toMatch(/marker/);
  expect(BRAIN_PROMPT).toMatch(/surligne/);
});
test("le cerveau : du code va dans write_code, les outils sont tous décrits, réponse en JSON", () => {
  expect(BRAIN_PROMPT).toMatch(/SQL[^\n]*write_code/);
  for (const t of ["write_step", "write_formula", "write_text", "write_code", "draw_diagram", "draw_sequence", "write_derivation", "draw_tree", "highlight", "new_section"]) expect(BRAIN_PROMPT).toContain(`"name":"${t}"`);
  expect(BRAIN_PROMPT).toMatch(/"say"/);
  expect(BRAIN_PROMPT).toMatch(/pas compris[^\n]*autrement/);
});
test("la voix : lit mot pour mot ce qui suit DIS, et n'explique rien d'elle-même", () => {
  expect(VOICE_PROMPT).toMatch(/DIS :/);
  expect(VOICE_PROMPT).toMatch(/mot pour mot/);
  expect(VOICE_PROMPT).toMatch(/n'explique jamais/i);
  expect(buildLiveConfig().thinkingConfig).toEqual({ thinkingLevel: "MINIMAL" });
});
test("une réexplication se redessine, jamais seulement à l'oral", () => {
  expect(BRAIN_PROMPT).toMatch(/réexpli[^\n]*redessine/i);
  expect(BRAIN_PROMPT).not.toMatch(/phrase d'attente/);
});
test("le prompt apprend à faire des schémas propres, avec des exemples que les outils acceptent", () => {
  expect(BRAIN_PROMPT).toMatch(/Schémas propres/);
  const examples = BRAIN_PROMPT.split("\n").filter((l) => l.startsWith("{\"tool\":")).map((l) => JSON.parse(l));
  expect(examples.length).toBeGreaterThanOrEqual(3);
  for (const e of examples) expect(parseToolCall(e.tool, e.args)).toMatchObject({ ok: true });
});
test("session vocale sans limite de durée : le contexte glisse au lieu de couper au bout de 15 min", () => {
  expect(buildLiveConfig().contextWindowCompression).toEqual({ slidingWindow: {} });
});
test("prompt du cerveau : le code s'explique ligne par ligne, avec des mots-clés à côté", () => {
  expect(BRAIN_PROMPT).toMatch(/"tool": "highlight", "args": \{"target_id": "[^"]+", "line": \d+, "note"/);
  expect(BRAIN_PROMPT).toMatch(/avant de passer à la suite/);
});
test("prompt du cerveau : un schéma qui se construit garde son id au lieu d'être recopié", () => {
  expect(BRAIN_PROMPT).toMatch(/même id/);
  expect(BRAIN_PROMPT).not.toMatch(/Pour montrer une évolution, redessine le schéma avec un nouvel id/);
});
test("la transcription du micro sait qu'on parle français avec des mots techniques", () => {
  const t = buildLiveConfig().inputAudioTranscription!;
  expect(t.languageCodes?.[0]).toBe("fr-FR");
  for (const word of ["sémaphore", "mutex", "notifyAll", "récursivité", "discriminant"]) expect(t.customVocabulary).toContain(word);
});
