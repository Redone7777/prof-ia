import { serve } from "@hono/node-server";
import { GoogleGenAI } from "@google/genai";
import { Hono } from "hono";
import { createToken } from "./token.ts";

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

serve({ fetch: app.fetch, port: PORT }, () => console.log(`API sur http://localhost:${PORT}`));
