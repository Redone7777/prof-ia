import { expect, test } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../../server/app.ts";
import type { SessionBrain } from "../../server/lesson.ts";
import { KeyRing } from "../../server/keyring.ts";
import { seanceStore } from "../../server/seances.ts";

const A = "AIzaSyAAAAAAAAAAAAAAAA1111";
const B = "AIzaSyBBBBBBBBBBBBBBBB2222";
async function setup(keys: string[], refuse: string[] = [], lesson: string[] | Error = [], claude?: SessionBrain) {
  const dir = mkdtempSync(join(tmpdir(), "app-"));
  const ring = new KeyRing(join(dir, "keys.json"), keys);
  await ring.load();
  const used: string[] = [];
  const app = createApp({
    ring,
    ...(claude ? { claude } : {}),
    seances: seanceStore(join(dir, "seances")),
    makeClient: (key) => ({
      models: {
        generateContentStream: async () => {
          if (lesson instanceof Error) throw lesson;
          return (async function* () { for (const text of lesson) yield { text }; })();
        },
      },
      authTokens: {
        create: async () => {
          used.push(key);
          if (refuse.includes(key)) throw new Error("API key not valid. Please pass a valid API key.");
          return { name: `tok-${key.slice(-4)}` };
        },
      },
    }),
  });
  const req = (path: string, init: RequestInit = {}) =>
    app.request(path, { ...init, headers: { host: "localhost:5173", "content-type": "application/json", ...(init.headers ?? {}) } });
  return { ring, used, req };
}

test("jeton : renvoie aussi l'id de la clé utilisée (jamais la clé)", async () => {
  const { req } = await setup([A]);
  const body = await (await req("/api/token")).json();
  expect(body).toMatchObject({ token: "tok-1111", keyId: "env-0" });
  expect(JSON.stringify(body)).not.toContain(A);
});
test("jeton : une clé refusée à la création est écartée et la suivante est essayée", async () => {
  const { req, used, ring } = await setup([A, B], [A]);
  const body = await (await req("/api/token")).json();
  expect(body.keyId).toBe("env-1");
  expect(used).toEqual([A, B]);
  expect(ring.list(Date.now())[0].status).toBe("key");
});
test("jeton : aucune clé utilisable → 503 avec un message clair", async () => {
  const { req } = await setup([]);
  const res = await req("/api/token");
  expect(res.status).toBe(503);
  expect((await res.json()).error).toMatch(/Aucune clé Gemini/);
});
test("le navigateur signale une clé épuisée → elle est mise de côté", async () => {
  const { req } = await setup([A, B]);
  const res = await req("/api/keys/env-0/failed", { method: "POST", body: JSON.stringify({ failure: "credits" }) });
  expect(await res.json()).toEqual({ ok: true, next: true });
  expect((await (await req("/api/token")).json()).keyId).toBe("env-1");
});
test("ajout et retrait de clé depuis l'appli ; la liste ne contient que la fin des clés", async () => {
  const { req } = await setup([]);
  const added = await (await req("/api/keys", { method: "POST", body: JSON.stringify({ key: B }) })).json();
  expect(added).toEqual([expect.objectContaining({ hint: "…2222", source: "app", status: "ok" })]);
  expect(JSON.stringify(added)).not.toContain(B);
  await req(`/api/keys/${added[0].id}`, { method: "DELETE" });
  expect(await (await req("/api/keys")).json()).toEqual([]);
});
test("une page d'un autre site est refusée", async () => {
  const { req } = await setup([A]);
  const res = await req("/api/keys", { method: "POST", body: JSON.stringify({ key: B }), headers: { origin: "https://evil.example" } });
  expect(res.status).toBe(403);
});
test("leçon : la réponse du cerveau est transmise au fil de l'eau", async () => {
  const { req } = await setup([A], [], ['[{"say":', '"A"}]']);
  const res = await req("/api/lesson", { method: "POST", body: JSON.stringify({ prompt: "?" }) });
  expect(res.status).toBe(200);
  expect(await res.text()).toBe('[{"say":"A"}]');
});
test("leçon : question vide → 400 ; cerveau indisponible → 503, sans mettre la clé de la voix de côté", async () => {
  const { req, ring } = await setup([A], [], new Error("429 RESOURCE_EXHAUSTED"));
  expect((await req("/api/lesson", { method: "POST", body: "{}" })).status).toBe(400);
  const res = await req("/api/lesson", { method: "POST", body: JSON.stringify({ prompt: "?" }) });
  expect(res.status).toBe(503);
  expect((await res.json()).error).toMatch(/RESOURCE_EXHAUSTED/);
  expect(ring.list(Date.now())[0].status).toBe("ok");
});
test("DELETE /api/seances/:id supprime la séance ; id invalide refusé", async () => {
  const { req } = await setup([A]);
  const call = (method: string, id: string, body?: object) => req(`/api/seances/${id}`, { method, headers: { "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  await call("PUT", "a1", { id: "a1", title: "t", createdAt: 1, updatedAt: 1, messages: [], board: {} });
  expect((await call("DELETE", "a1")).status).toBe(200);
  expect((await call("GET", "a1")).status).toBe(404);
  expect((await call("DELETE", "A_B")).status).toBe(400);
});

test("leçon avec Claude Code : il reçoit la séance et la conversation, et l'appli sait qui a répondu", async () => {
  const got: object[] = [];
  const claude: SessionBrain = {
    available: async () => true,
    desync: () => {},
    async *open(r) { got.push(r); yield { text: "[{}]", thought: false }; },
  };
  const { req } = await setup([A], [], ["gemini"], claude);
  const res = await req("/api/lesson", { method: "POST", body: JSON.stringify({ prompt: "Q", history: "Élève : salut", seance: "s1" }) });
  expect(await res.text()).toBe("[{}]");
  expect(res.headers.get("x-prof-brain")).toBe("claude");
  expect(got[0]).toMatchObject({ prompt: "Q", history: "Élève : salut", seance: "s1" });
});
test("leçon : Gemini saturé partout → message simple, pas l'erreur brute de Google", async () => {
  const raw = `{"error":{"message":"{\\n \\"error\\": {\\n \\"code\\": 503,\\n \\"message\\": \\"This model is currently experiencing high demand.\\",\\n \\"status\\": \\"UNAVAILABLE\\"\\n }\\n}\\n","code":503,"status":"Service Unavailable"}}`;
  const { req } = await setup([A], [], new Error(raw));
  const res = await req("/api/lesson", { method: "POST", body: JSON.stringify({ prompt: "?" }) });
  expect(res.status).toBe(503);
  const { error } = await res.json();
  expect(error).toMatch(/saturé/);
  expect(error).not.toMatch(/[{}]/);
});

/** Faux Claude Code pour l'état affiché dans le menu Clés API. */
function claudeStatus(connected: boolean, fail = false): SessionBrain & { checks: boolean[] } {
  const checks: boolean[] = [];
  return {
    checks,
    plan: "pro",
    available: async (_now, force = false) => { checks.push(force); return connected; },
    desync: () => {},
    async *open() { if (fail) throw new Error("Claude Code s'est arrêté"); yield { text: "[{}]", thought: false }; },
  };
}
test("état de Claude Code pour le menu : connecté (avec l'abonnement), absent, ou désactivé", async () => {
  expect(await (await (await setup([A], [], [], claudeStatus(true))).req("/api/claude")).json()).toEqual({ status: "connected", plan: "pro" });
  expect(await (await (await setup([A], [], [], claudeStatus(false))).req("/api/claude")).json()).toEqual({ status: "absent" });
  expect(await (await (await setup([A])).req("/api/claude")).json()).toEqual({ status: "off" });
});
test("menu ouvert : on revérifie tout de suite si Claude vient d'être connecté", async () => {
  const c = claudeStatus(false);
  const { req } = await setup([A], [], [], c);
  await req("/api/claude?check=1");
  expect(c.checks).toEqual([true]);
});
test("Claude a échoué : il est en pause jusqu'à une heure donnée, et le menu le dit", async () => {
  const { req } = await setup([A], [], ["gemini"], claudeStatus(true, true));
  await (await req("/api/lesson", { method: "POST", body: JSON.stringify({ prompt: "?" }) })).text();
  const body = await (await req("/api/claude")).json();
  expect(body.status).toBe("paused");
  expect(body.retryAt).toBeGreaterThan(Date.now());
});
test("modèle de Claude : affiché dans l'état, changeable entre Sonnet et Haiku seulement", async () => {
  let model = "sonnet";
  const c = { ...claudeStatus(true), get model() { return model; }, setModel: (m: string) => { model = m; } } as SessionBrain;
  const { req } = await setup([A], [], [], c);
  expect((await (await req("/api/claude")).json()).model).toBe("sonnet");
  const res = await req("/api/claude", { method: "POST", body: JSON.stringify({ model: "haiku" }) });
  expect((await res.json()).model).toBe("haiku");
  expect((await req("/api/claude", { method: "POST", body: JSON.stringify({ model: "opus" }) })).status).toBe(400);
  expect(model).toBe("haiku");
});
