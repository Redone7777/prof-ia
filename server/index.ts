import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { GoogleGenAI } from "@google/genai";
import { Hono } from "hono";
import { createToken } from "./token.ts";
import { seanceStore } from "./seances.ts";
import { SEANCE_ID, type Seance } from "../shared/seance.ts";

const PORT = 8787;
const app = new Hono();

app.get("/api/token", async (c) => {
  const apiKey = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  if (!apiKey) return c.json({ error: "GEMINI_API_KEY manquante" }, 500);
  try {
    const client = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta" } });
    return c.json(await createToken(client, new Date()));
  } catch (err) {
    console.error("[token]", err);
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});

// Séances de révision : fichiers JSON dans data/seances (ignoré par Git).
const seances = seanceStore(fileURLToPath(new URL("../data/seances/", import.meta.url)));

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

// Uniquement en local : sinon n'importe quelle machine du réseau pourrait obtenir des jetons sur ta clé.
serve({ fetch: app.fetch, port: PORT, hostname: "127.0.0.1" }, () => console.log(`API sur http://127.0.0.1:${PORT}`));
