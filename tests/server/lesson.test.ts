import { expect, test } from "vitest";
import { BRAIN_MODELS, streamLesson, type BrainClient } from "../../server/lesson.ts";

const collect = async (it: AsyncIterable<string>) => { let s = ""; for await (const t of it) s += t; return s; };
function brain(behaviour: (key: string, model: string) => string[] | Error) {
  const calls: { key: string; params: any }[] = [];
  const makeClient = (key: string): BrainClient => ({ models: { generateContentStream: async (params: any) => {
    calls.push({ key, params });
    const r = behaviour(key, params.model);
    if (r instanceof Error) throw r;
    return (async function* () { for (const text of r) yield { text }; })();
  } } });
  return { calls, makeClient };
}

test("le cerveau reçoit la question, l'image et la consigne, et répond au fil de l'eau en JSON", async () => {
  const b = brain(() => ["[{", "}]"]);
  expect(await collect(streamLesson(b.makeClient, ["k1"], { prompt: "Les index ?", image: "AAA" }))).toBe("[{}]");
  const p = b.calls[0].params;
  expect(p.model).toBe("gemini-helium");
  expect(p.config.responseMimeType).toBe("application/json");
  expect(p.config.systemInstruction).toMatch(/write_step/);
  expect(p.contents[0].parts).toEqual([{ inlineData: { data: "AAA", mimeType: "image/jpeg" } }, { text: "Les index ?" }]);
});
test("clé épuisée ou modèle saturé : on essaie la clé suivante, puis le modèle de secours", async () => {
  const b = brain((key, model) => (model === BRAIN_MODELS[1] && key === "k2" ? ["ok"] : new Error("429 RESOURCE_EXHAUSTED")));
  expect(await collect(streamLesson(b.makeClient, ["k1", "k2"], { prompt: "?" }))).toBe("ok");
  expect(b.calls.map((c) => `${c.params.model}/${c.key}`)).toEqual([`${BRAIN_MODELS[0]}/k1`, `${BRAIN_MODELS[0]}/k2`, `${BRAIN_MODELS[1]}/k1`, `${BRAIN_MODELS[1]}/k2`]);
});
test("tout échoue → la dernière erreur ; aucune clé → message clair", async () => {
  await expect(collect(streamLesson(brain(() => new Error("503 saturé")).makeClient, ["k1"], { prompt: "?" }))).rejects.toThrow(/503/);
  await expect(collect(streamLesson(brain(() => []).makeClient, [], { prompt: "?" }))).rejects.toThrow(/clé/i);
});
test("un modèle épuisé n'est pas réessayé à chaque question, puis l'est de nouveau après un délai", async () => {
  const b = brain((_k, model) => (model === BRAIN_MODELS[0] ? new Error("429 quota PerMinute") : ["ok"]));
  const resting = new Map<string, number>();
  let now = 0;
  const ask = () => collect(streamLesson(b.makeClient, ["k1"], { prompt: "?" }, { resting, now: () => now }));
  await ask(); await ask();
  expect(b.calls.map((c) => c.params.model)).toEqual([BRAIN_MODELS[0], BRAIN_MODELS[1], BRAIN_MODELS[1]]);
  now = 61_000; await ask();
  expect(b.calls[3].params.model).toBe(BRAIN_MODELS[0]);
});
test("un modèle muet est abandonné après le délai, pour toutes les clés", async () => {
  const calls: string[] = [];
  const makeClient = (key: string): BrainClient => ({ models: { generateContentStream: (p) => {
    calls.push(`${p.model}/${key}`);
    return p.model === BRAIN_MODELS[0] ? new Promise(() => {}) : Promise.resolve((async function* () { yield { text: "ok" }; })());
  } } });
  expect(await collect(streamLesson(makeClient, ["k1", "k2"], { prompt: "?" }, { firstTextMs: 20 }))).toBe("ok");
  expect(calls).toEqual([`${BRAIN_MODELS[0]}/k1`, `${BRAIN_MODELS[1]}/k1`]);
});
test("une clé sans crédits n'est pas essayée avec les autres modèles", async () => {
  const b = brain((key, model) => (key === "k1" ? new Error("402 Your prepayment credits are depleted.") : model === BRAIN_MODELS[0] ? new Error("503 saturé") : ["ok"]));
  expect(await collect(streamLesson(b.makeClient, ["k1", "k2"], { prompt: "?" }))).toBe("ok");
  expect(b.calls.map((c) => `${c.params.model}/${c.key}`)).toEqual([`${BRAIN_MODELS[0]}/k1`, `${BRAIN_MODELS[0]}/k2`, `${BRAIN_MODELS[1]}/k2`]);
});

test("question difficile : le cerveau réfléchit plus (HIGH), sinon il répond vite (LOW)", async () => {
  const b = brain(() => ["ok"]);
  await collect(streamLesson(b.makeClient, ["k1"], { prompt: "?", deep: true }));
  await collect(streamLesson(b.makeClient, ["k1"], { prompt: "?" }));
  expect(b.calls.map((c) => c.params.config.thinkingConfig)).toEqual([{ thinkingLevel: "HIGH", includeThoughts: true }, { thinkingLevel: "LOW", includeThoughts: true }]);
});
test("un modèle qui réfléchit n'est pas pris pour un modèle muet, et sa réflexion n'est pas envoyée", async () => {
  const calls: string[] = [];
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const thought = { candidates: [{ content: { parts: [{ text: "je cherche…", thought: true }] } }] };
  const makeClient = (key: string): BrainClient => ({ models: { generateContentStream: async (p) => {
    calls.push(p.model);
    return (async function* () {
      for (let i = 0; i < 6; i++) { await wait(10); yield thought; }
      yield { candidates: [{ content: { parts: [{ text: "[{" }, { text: "}]" }] } }] };
    })();
  } } });
  expect(await collect(streamLesson(makeClient, ["k1"], { prompt: "?", deep: true }, { firstTextMs: 25 }))).toBe("[{}]");
  expect(calls).toEqual([BRAIN_MODELS[0]]);
});

test("l'image du tableau (dessins de l'élève) part avec la photo et la question", async () => {
  const b = brain(() => ["ok"]);
  await collect(streamLesson(b.makeClient, ["k1"], { prompt: "Corrige", image: "PHOTO", board: "TABLEAU" }));
  expect(b.calls[0].params.contents[0].parts).toEqual([
    { inlineData: { data: "PHOTO", mimeType: "image/jpeg" } },
    { inlineData: { data: "TABLEAU", mimeType: "image/jpeg" } },
    { text: "Corrige" },
  ]);
});

/** Faux Claude Code : `answer` donne la réponse, ou l'erreur, pour chaque question. */
function claude(answer: () => string[] | Error, ok = true) {
  const asked: string[] = [];
  const desynced: string[] = [];
  return {
    asked, desynced,
    available: async () => ok,
    desync: (s: string) => { desynced.push(s); },
    async *open(req: { prompt: string }) {
      asked.push(req.prompt);
      const r = answer();
      if (r instanceof Error) throw r;
      for (const text of r) yield { text, thought: false };
    },
  };
}

test("Claude Code connecté : il prépare la leçon, Gemini n'est pas appelé", async () => {
  const b = brain(() => ["gemini"]);
  const c = claude(() => ["[{", "}]"]);
  const served: string[] = [];
  expect(await collect(streamLesson(b.makeClient, ["k1"], { prompt: "?", seance: "s1" }, { claude: c, onServed: (w) => served.push(w) }))).toBe("[{}]");
  expect(b.calls).toHaveLength(0);
  expect(served).toEqual(["claude"]);
});
test("Claude indisponible : Gemini prend le relais, Claude se repose, puis on le réessaie", async () => {
  const b = brain(() => ["gemini"]);
  const c = claude(() => new Error("Claude Code s'est arrêté"));
  const resting = new Map<string, number>();
  const served: string[] = [];
  let now = 0;
  const ask = () => collect(streamLesson(b.makeClient, ["k1"], { prompt: "?", seance: "s1" }, { claude: c, resting, now: () => now, onServed: (w) => served.push(w) }));
  expect(await ask()).toBe("gemini");
  expect(served).toEqual([BRAIN_MODELS[0]]);
  expect(c.desynced).toEqual(["s1"]);
  await ask();
  expect(c.asked).toHaveLength(1);
  now = 11 * 60_000;
  await ask();
  expect(c.asked).toHaveLength(2);
});
test("limite de l'abonnement Claude : il se repose jusqu'à l'heure annoncée", async () => {
  const b = brain(() => ["gemini"]);
  const c = claude(() => Object.assign(new Error("usage limit reached"), { until: 5 * 3600_000 }));
  const resting = new Map<string, number>();
  let now = 0;
  const ask = () => collect(streamLesson(b.makeClient, ["k1"], { prompt: "?" }, { claude: c, resting, now: () => now }));
  await ask();
  now = 4 * 3600_000; await ask();
  expect(c.asked).toHaveLength(1);
  now = 5 * 3600_000 + 1; await ask();
  expect(c.asked).toHaveLength(2);
});
test("Claude Code non connecté : Gemini seul, comme avant", async () => {
  const b = brain(() => ["gemini"]);
  const c = claude(() => ["claude"], false);
  expect(await collect(streamLesson(b.makeClient, ["k1"], { prompt: "?" }, { claude: c }))).toBe("gemini");
  expect(c.asked).toHaveLength(0);
});
test("sans clé Gemini, Claude Code suffit pour préparer la leçon", async () => {
  expect(await collect(streamLesson(brain(() => []).makeClient, [], { prompt: "?" }, { claude: claude(() => ["ok"]) }))).toBe("ok");
});
test("Gemini ne garde rien d'une question à l'autre : il reçoit la conversation avant la question", async () => {
  const b = brain(() => ["ok"]);
  await collect(streamLesson(b.makeClient, ["k1"], { prompt: "Q", history: "Élève : salut" }));
  expect(b.calls[0].params.contents[0].parts).toEqual([{ text: "Élève : salut\n\nQ" }]);
});
