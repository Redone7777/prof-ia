import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { GoogleGenAI } from "@google/genai";
import { createApp } from "./app.ts";
import { KeyRing } from "./keyring.ts";
import type { BrainClient } from "./lesson.ts";
import { seanceStore } from "./seances.ts";
import type { TokenClient } from "./token.ts";

// 8787 est souvent pris par d'autres outils. Autre port : PROF_IA_API_PORT=9000 npm run dev
const PORT = Number(process.env.PROF_IA_API_PORT) || 8788;
const data = (path: string) => fileURLToPath(new URL(`../data/${path}`, import.meta.url));

// Clés : GEMINI_API_KEYS (séparées par des virgules), GEMINI_API_KEY, GOOGLE_API_KEY,
// puis celles ajoutées dans l'appli (data/keys.json, ignoré par Git).
const env = process.env;
const ring = new KeyRing(data("keys.json"), [...(env.GEMINI_API_KEYS ?? "").split(","), env.GEMINI_API_KEY ?? "", env.GOOGLE_API_KEY ?? ""]);
await ring.load();

const app = createApp({
  ring,
  seances: seanceStore(data("seances/")),
  makeClient: (apiKey) => new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta" } }) as unknown as TokenClient & BrainClient,
});

// Uniquement en local : sinon n'importe quelle machine du réseau pourrait obtenir des jetons sur tes clés.
serve({ fetch: app.fetch, port: PORT, hostname: "127.0.0.1" }, () =>
  console.log(`API sur http://127.0.0.1:${PORT} (${ring.list(Date.now()).length} clé(s) Gemini)`));
