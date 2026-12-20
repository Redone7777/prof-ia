import { Hono } from "hono";
import { createToken, type TokenClient } from "./token.ts";
import { isLocalRequest } from "./guard.ts";
import type { KeyRing } from "./keyring.ts";
import type { seanceStore } from "./seances.ts";
import { classifyKeyFailure, KEY_FAILURES, type KeyFailure } from "../shared/keys.ts";
import { SEANCE_ID, type Seance } from "../shared/seance.ts";

export interface AppDeps {
  ring: KeyRing;
  seances: ReturnType<typeof seanceStore>;
  makeClient: (apiKey: string) => TokenClient;
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

export function createApp({ ring, seances, makeClient }: AppDeps) {
  const app = new Hono();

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

  return app;
}
