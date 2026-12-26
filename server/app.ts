import { Hono } from "hono";
import { CLAUDE_MODELS } from "./claude.ts";
import { streamLesson, type BrainClient, type SessionBrain } from "./lesson.ts";
import { createToken, type TokenClient } from "./token.ts";
import { isLocalRequest } from "./guard.ts";
import type { KeyRing } from "./keyring.ts";
import type { seanceStore } from "./seances.ts";
import { classifyKeyFailure, KEY_FAILURES, type KeyFailure } from "../shared/keys.ts";
import { SEANCE_ID, type Seance } from "../shared/seance.ts";

export interface AppDeps {
  ring: KeyRing;
  seances: ReturnType<typeof seanceStore>;
  makeClient: (apiKey: string) => TokenClient & BrainClient;
  /** Claude Code, cerveau principal s'il est installé et connecté. */
  claude?: SessionBrain;
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Erreur du cerveau lisible par l'élève : Google renvoie parfois son JSON brut. */
function lessonError(err: unknown): string {
  const m = message(err);
  if (/\b503\b|UNAVAILABLE|high demand|overloaded/i.test(m)) return "Les modèles du prof sont saturés en ce moment. Réessaie dans une minute.";
  return m;
}

export function createApp({ ring, seances, makeClient, claude }: AppDeps) {
  const app = new Hono();
  /** Modèles et clés du cerveau à laisser reposer (quota atteint, muets…). */
  const resting = new Map<string, number>();

  // Seule l'appli locale peut parler à ce serveur (pas les autres sites ouverts dans le navigateur).
  app.use("/api/*", async (c, next) => {
    if (!isLocalRequest(c.req.header("host"), c.req.header("origin"))) return c.json({ error: "accès refusé" }, 403);
    await next();
  });

  // Jeton temporaire : essaie les clés dans l'ordre ; une clé refusée par Google est écartée.
  app.get("/api/token", async (c) => {
    for (;;) {
      const picked = ring.pick(Date.now());
      if (!picked) {
        const none = ring.list(Date.now()).length === 0;
        return c.json({
          error: none
            ? "Aucune clé Gemini : ajoute-en une avec le bouton Clés API."
            : "Toutes les clés Gemini sont épuisées ou refusées : ajoute une autre clé (bouton Clés API) ou réessaie plus tard.",
        }, 503);
      }
      try {
        return c.json({ ...(await createToken(makeClient(picked.key), new Date())), keyId: picked.id });
      } catch (err) {
        const failure = classifyKeyFailure(message(err));
        if (!failure) {
          console.error("[token]", err);
          return c.json({ error: message(err) }, 500);
        }
        console.warn(`[token] clé ${picked.id} écartée (${failure})`);
        ring.markFailed(picked.id, failure, Date.now());
      }
    }
  });

  // Leçon préparée par le cerveau, transmise au fil de l'eau (JSON brut, découpé par le navigateur).
  app.post("/api/lesson", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { prompt?: unknown; image?: unknown; deep?: unknown; board?: unknown; history?: unknown; seance?: unknown } | null;
    if (typeof body?.prompt !== "string" || !body.prompt.trim()) return c.json({ error: "question vide" }, 400);
    const image = typeof body.image === "string" && body.image ? body.image : undefined;
    const text = (v: unknown) => (typeof v === "string" && v ? v : undefined);
    const extra = { board: text(body.board), history: text(body.history), seance: text(body.seance) };
    let served = "";
    const lesson = streamLesson(
      makeClient,
      ring.usable(Date.now()),
      { prompt: body.prompt, image, deep: body.deep === true, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v)) },
      { resting, signal: c.req.raw.signal, ...(claude ? { claude } : {}), onServed: (name) => { served = name; } },
    );
    let first: IteratorResult<string, void>;
    try {
      first = await lesson.next();
    } catch (err) {
      return c.json({ error: lessonError(err) }, 503);
    }
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        if (!first.done) ctrl.enqueue(encoder.encode(first.value));
      },
      async pull(ctrl) {
        try {
          const r = await lesson.next();
          if (r.done) ctrl.close();
          else ctrl.enqueue(encoder.encode(r.value));
        } catch (err) {
          ctrl.error(err);
        }
      },
      async cancel() {
        await lesson.return();
      },
    });
    // Cerveau qui répond (claude ou le modèle Gemini) : affiché dans l'appli.
    return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Prof-Brain": served } });
  });

  // État de Claude Code pour le menu Clés API. ?check=1 (menu ouvert) : revérifie tout de suite, sans attendre le cache.
  app.get("/api/claude", async (c) => {
    if (!claude) return c.json({ status: "off" });
    const now = Date.now();
    const plan = () => ({ ...(claude.plan ? { plan: claude.plan } : {}), ...(claude.model ? { model: claude.model } : {}) });
    const until = resting.get("claude") ?? 0;
    if (until > now) return c.json({ status: "paused", retryAt: until, ...plan() });
    if (!(await claude.available(now, c.req.query("check") === "1"))) return c.json({ status: "absent" });
    return c.json({ status: "connected", ...plan() });
  });

  // Choix du modèle de Claude dans le menu Clés API : sonnet ou haiku.
  app.post("/api/claude", async (c) => {
    if (!claude?.setModel) return c.json({ error: "Claude Code n'est pas utilisé" }, 400);
    const body = (await c.req.json().catch(() => null)) as { model?: unknown } | null;
    const model = String(body?.model ?? "");
    if (!(CLAUDE_MODELS as readonly string[]).includes(model)) return c.json({ error: "modèle inconnu : sonnet ou haiku" }, 400);
    try {
      claude.setModel(model);
    } catch (err) {
      return c.json({ error: message(err) }, 400);
    }
    return c.json({ model: claude.model });
  });

  app.get("/api/keys", (c) => c.json(ring.list(Date.now())));

  app.post("/api/keys", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { key?: unknown } | null;
    try {
      await ring.add(typeof body?.key === "string" ? body.key : "");
      return c.json(ring.list(Date.now()));
    } catch (err) {
      return c.json({ error: message(err) }, 400);
    }
  });

  app.delete("/api/keys/:id", async (c) => {
    try {
      await ring.remove(c.req.param("id"));
      return c.json(ring.list(Date.now()));
    } catch (err) {
      return c.json({ error: message(err) }, 400);
    }
  });

  // Le navigateur signale qu'une session a échoué à cause de la clé (quota, crédits, clé refusée).
  app.post("/api/keys/:id/failed", async (c) => {
    const body = (await c.req.json().catch(() => null)) as { failure?: unknown } | null;
    const failure = body?.failure as KeyFailure;
    if (!KEY_FAILURES.includes(failure)) return c.json({ error: "raison inconnue" }, 400);
    ring.markFailed(c.req.param("id"), failure, Date.now());
    return c.json({ ok: true, next: ring.pick(Date.now()) !== null });
  });

  // Séances de révision.
  app.get("/api/seances", async (c) => c.json(await seances.list()));

  app.get("/api/seances/:id", async (c) => {
    const id = c.req.param("id");
    if (!SEANCE_ID.test(id)) return c.json({ error: "id invalide" }, 400);
    const s = await seances.get(id);
    return s ? c.json(s) : c.json({ error: "séance introuvable" }, 404);
  });

  app.put("/api/seances/:id", async (c) => {
    const id = c.req.param("id");
    const body = (await c.req.json().catch(() => null)) as Seance | null;
    if (!SEANCE_ID.test(id) || !body || body.id !== id || !Array.isArray(body.messages)) return c.json({ error: "séance invalide" }, 400);
    await seances.save(body);
    return c.json({ ok: true });
  });

  app.delete("/api/seances/:id", async (c) => {
    const id = c.req.param("id");
    if (!SEANCE_ID.test(id)) return c.json({ error: "id invalide" }, 400);
    await seances.remove(id);
    return c.json({ ok: true });
  });

  return app;
}
