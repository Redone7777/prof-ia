import { expect, test } from "vitest";
import { ClaudeBrain, claudeArgs, seanceUuid, type ClaudeProcess } from "../../server/claude.ts";

/** Faux Claude Code : on voit ce que le serveur lui écrit, et on lui fait répondre ce qu'on veut. */
function fakeClaude() {
  const procs: { args: string[]; cwd: string; written: any[]; killed: boolean; emit(m: object): void; exit(code: number, stderr?: string): void }[] = [];
  const spawn = (args: string[], cwd: string): ClaudeProcess => {
    let line: (l: string) => void = () => {};
    let exit: (code: number | null, stderr: string) => void = () => {};
    const p = {
      args, cwd, written: [] as any[], killed: false,
      emit: (m: object) => line(JSON.stringify(m)),
      exit: (code: number, stderr = "") => exit(code, stderr),
    };
    procs.push(p);
    return {
      write: (l) => p.written.push(JSON.parse(l)),
      kill: () => { p.killed = true; },
      onLine: (cb) => { line = cb; },
      onExit: (cb) => { exit = cb; },
    };
  };
  return { procs, spawn };
}

const delta = (type: "text_delta" | "thinking_delta", value: string) =>
  ({ type: "stream_event", event: { type: "content_block_delta", delta: type === "text_delta" ? { type, text: value } : { type, thinking: value } } });
const done = { type: "result", subtype: "success", is_error: false };
const tick = () => new Promise((r) => setTimeout(r, 0));

function brain(f = fakeClaude(), auth: () => Promise<boolean> = async () => true) {
  return new ClaudeBrain({ spawn: f.spawn, cwd: "/tmp/cerveau", systemPromptFile: "/tmp/cerveau/prompt.txt", checkAuth: auth });
}

/** Lance une question et laisse le faux Claude répondre une fois le message reçu. */
async function ask(b: ClaudeBrain, f: ReturnType<typeof fakeClaude>, req: Parameters<ClaudeBrain["open"]>[0], answer: object[], signal = new AbortController().signal) {
  const out: { text: string; thought: boolean }[] = [];
  const run = (async () => { for await (const c of b.open(req, signal)) out.push(c); })();
  await tick();
  const p = f.procs.at(-1)!;
  for (const m of answer) p.emit(m);
  await run;
  return out;
}

test("Claude Code tourne sans outils, sans les réglages ni les serveurs MCP de l'utilisateur, avec le prompt du prof", () => {
  const args = claudeArgs({ systemPromptFile: "/c/prompt.txt", model: "sonnet", effort: "medium", session: { id: "abc", resume: false } });
  const after = (flag: string) => args[args.indexOf(flag) + 1];
  expect(args).toContain("-p");
  expect(after("--input-format")).toBe("stream-json");
  expect(after("--output-format")).toBe("stream-json");
  expect(args).toContain("--include-partial-messages");
  expect(after("--tools")).toBe("");
  expect(after("--setting-sources")).toBe("");
  expect(args).toContain("--strict-mcp-config");
  expect(args).toContain("--disable-slash-commands");
  expect(after("--system-prompt-file")).toBe("/c/prompt.txt");
  expect(after("--model")).toBe("sonnet");
  expect(after("--effort")).toBe("medium");
  expect(after("--session-id")).toBe("abc");
  expect(claudeArgs({ systemPromptFile: "p", model: "haiku", effort: "medium", session: { id: "abc", resume: true } })).toContain("--resume");
});

test("chaque séance a toujours la même session Claude, deux séances en ont deux différentes", () => {
  expect(seanceUuid("My4nb2ej-mb856q")).toBe(seanceUuid("My4nb2ej-mb856q"));
  expect(seanceUuid("My4nb2ej-mb856q")).not.toBe(seanceUuid("autre"));
  expect(seanceUuid("x")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("la réponse arrive au fil de l'eau ; la réflexion est signalée sans être envoyée", async () => {
  const f = fakeClaude();
  const b = brain(f);
  const out = await ask(b, f, { prompt: "Les mutex ?", seance: "s1" }, [delta("thinking_delta", "hmm"), delta("text_delta", "[{"), delta("text_delta", "}]"), done]);
  expect(out).toEqual([{ text: "", thought: true }, { text: "[{", thought: false }, { text: "}]", thought: false }]);
  expect(f.procs[0].written[0]).toEqual({ type: "user", message: { role: "user", content: [{ type: "text", text: "Les mutex ?" }] } });
});

test("la photo de l'élève et l'image du tableau passent avant la question", async () => {
  const f = fakeClaude();
  await ask(brain(f), f, { prompt: "?", image: "AAA", board: "BBB", seance: "s1" }, [done]);
  const img = (data: string) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } });
  expect(f.procs[0].written[0].message.content).toEqual([img("AAA"), img("BBB"), { type: "text", text: "?" }]);
});

test("une même séance garde sa session ouverte : Claude se souvient, on ne lui redonne pas la conversation", async () => {
  const f = fakeClaude();
  const b = brain(f);
  await ask(b, f, { prompt: "Q1", history: "Élève : bonjour", seance: "s1" }, [done]);
  await ask(b, f, { prompt: "Q2", history: "Élève : bonjour\nProf : …", seance: "s1" }, [done]);
  expect(f.procs).toHaveLength(1);
  const texts = f.procs[0].written.map((m) => m.message.content.at(-1).text);
  expect(texts[0]).toBe("Élève : bonjour\n\nQ1");
  expect(texts[1]).toBe("Q2");
  await ask(b, f, { prompt: "Autre", seance: "s2" }, [done]);
  expect(f.procs).toHaveLength(2);
  expect(f.procs[1].args[f.procs[1].args.indexOf("--session-id") + 1]).toBe(seanceUuid("s2"));
});

test("si Gemini a répondu entre-temps, Claude reçoit de nouveau la conversation", async () => {
  const f = fakeClaude();
  const b = brain(f);
  await ask(b, f, { prompt: "Q1", seance: "s1" }, [done]);
  b.desync("s1");
  await ask(b, f, { prompt: "Q2", history: "H", seance: "s1" }, [done]);
  expect(f.procs[0].written[1].message.content[0].text).toBe("H\n\nQ2");
});

test("l'élève coupe : Claude est interrompu sans fermer la session, et la question suivante redonne la conversation", async () => {
  const f = fakeClaude();
  const b = brain(f);
  const stop = new AbortController();
  const out: string[] = [];
  const run = (async () => { for await (const c of b.open({ prompt: "Long", seance: "s1" }, stop.signal)) out.push(c.text); })();
  await tick();
  f.procs[0].emit(delta("text_delta", "[{"));
  await tick();
  stop.abort();
  await run;
  expect(f.procs[0].written[1]).toMatchObject({ type: "control_request", request: { subtype: "interrupt" } });
  expect(f.procs[0].killed).toBe(false);
  // La question suivante attend que Claude ait vraiment fini le tour coupé.
  const next = ask(b, f, { prompt: "Q2", history: "H", seance: "s1" }, []);
  await tick();
  expect(f.procs[0].written).toHaveLength(2);
  f.procs[0].emit({ type: "result", subtype: "error_during_execution", is_error: true });
  await tick();
  expect(f.procs[0].written[2].message.content[0].text).toBe("H\n\nQ2");
  f.procs[0].emit(done);
  await next;
});

test("limite de l'abonnement atteinte : erreur, avec l'heure où Claude redevient disponible", async () => {
  const f = fakeClaude();
  const b = brain(f);
  const err = await ask(b, f, { prompt: "?", seance: "s1" }, [
    { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: 1_800_000_000 } },
    { type: "result", subtype: "success", is_error: true, result: "Claude AI usage limit reached" },
  ]).catch((e) => e);
  expect(err.message).toMatch(/limit/);
  expect(err.until).toBe(1_800_000_000_000);
});

test("Claude Code s'arrête en pleine réponse : erreur, puis la session est reprise à la question suivante", async () => {
  const f = fakeClaude();
  const b = brain(f);
  const run = ask(b, f, { prompt: "?", seance: "s1" }, []);
  await tick();
  f.procs[0].exit(1, "boom");
  await expect(run).rejects.toThrow(/boom|arrêté/);
  await ask(b, f, { prompt: "Q2", seance: "s1" }, [done]);
  expect(f.procs).toHaveLength(2);
  expect(f.procs[1].args).toContain("--resume");
});

test("séance rouverte plus tard : la session existe déjà, on la reprend avec son contexte", async () => {
  const f = fakeClaude();
  const b = brain(f);
  const run = ask(b, f, { prompt: "?", seance: "ancienne" }, []);
  await tick();
  f.procs[0].exit(1, `Error: Session ID ${seanceUuid("ancienne")} is already in use.`);
  await tick();
  expect(f.procs).toHaveLength(2);
  expect(f.procs[1].args[f.procs[1].args.indexOf("--resume") + 1]).toBe(seanceUuid("ancienne"));
  expect(f.procs[1].written[0].message.content[0].text).toBe("?");
  f.procs[1].emit(done);
  await run;
});

test("Claude Code absent ou non connecté : indisponible, et on ne revérifie pas à chaque question", async () => {
  let checks = 0;
  const b = brain(fakeClaude(), async () => { checks++; return false; });
  expect(await b.available(0)).toBe(false);
  expect(await b.available(1000)).toBe(false);
  expect(checks).toBe(1);
  expect(await b.available(10 * 60_000)).toBe(false);
  expect(checks).toBe(2);
  expect(await brain(fakeClaude()).available(0)).toBe(true);
});

test("une session sans question depuis longtemps est fermée", async () => {
  const f = fakeClaude();
  const b = brain(f);
  await ask(b, f, { prompt: "?", seance: "s1" }, [done]);
  b.closeIdle(Date.now() + 60 * 60_000);
  expect(f.procs[0].killed).toBe(true);
});

test("Claude ne confirme jamais la fin d'un tour coupé : la session est relancée au lieu de bloquer la question suivante", async () => {
  const f = fakeClaude();
  const b = new ClaudeBrain({ spawn: f.spawn, cwd: "/tmp/cerveau", systemPromptFile: "p", checkAuth: async () => true, stuckMs: 20 });
  const stop = new AbortController();
  const run = (async () => { for await (const _ of b.open({ prompt: "Long", seance: "s1" }, stop.signal)); })();
  await tick();
  stop.abort();
  await run;
  const next = ask(b, f, { prompt: "Q2", seance: "s1" }, []);
  await new Promise((r) => setTimeout(r, 40));
  expect(f.procs[0].killed).toBe(true);
  expect(f.procs).toHaveLength(2);
  expect(f.procs[1].args).toContain("--resume");
  f.procs[1].emit(done);
  await next;
});

test("connexion : on retient l'abonnement, et une vérification forcée ignore le cache", async () => {
  let checks = 0;
  const b = new ClaudeBrain({ spawn: fakeClaude().spawn, cwd: "/tmp", systemPromptFile: "p", checkAuth: async () => { checks++; return { loggedIn: checks > 1, plan: "max" }; } });
  expect(await b.available(0)).toBe(false);
  expect(await b.available(1000, true)).toBe(true);
  expect(b.plan).toBe("max");
  expect(checks).toBe(2);
});

test("modèle : Sonnet par défaut, effort toujours moyen, jamais Opus", async () => {
  const f = fakeClaude();
  const b = brain(f);
  expect(b.model).toBe("sonnet");
  await ask(b, f, { prompt: "?", seance: "s1" }, [done]);
  const args = f.procs[0].args;
  expect(args[args.indexOf("--model") + 1]).toBe("sonnet");
  expect(args[args.indexOf("--effort") + 1]).toBe("medium");
  expect(args.join(" ")).not.toMatch(/opus/);
  expect(() => b.setModel("opus" as never)).toThrow();
});
test("changer de modèle : la session de la séance est reprise avec le nouveau modèle, sans perdre le contexte", async () => {
  const f = fakeClaude();
  const b = brain(f);
  await ask(b, f, { prompt: "Q1", seance: "s1" }, [done]);
  b.setModel("haiku");
  await ask(b, f, { prompt: "Q2", history: "H", seance: "s1" }, [done]);
  expect(f.procs[0].killed).toBe(true);
  const args = f.procs[1].args;
  expect(args[args.indexOf("--model") + 1]).toBe("haiku");
  expect(args).toContain("--resume");
  expect(f.procs[1].written[0].message.content[0].text).toBe("Q2");
});
