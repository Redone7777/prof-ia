import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { GoogleGenAI } from "@google/genai";
import { createApp } from "./app.ts";
import { ClaudeBrain, claudeLoggedIn, spawnClaude } from "./claude.ts";
import { BRAIN_PROMPT } from "../shared/prompt.ts";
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

// Claude Code (abonnement Claude de l'utilisateur) prépare les leçons s'il est installé et connecté ; Gemini sert de secours.
// Désactivé avec PROF_IA_CLAUDE=off. Modèle et effort : PROF_IA_CLAUDE_MODEL (opus), PROF_IA_CLAUDE_EFFORT (high).
// Dossier hors du projet : Claude Code n'y trouve aucun CLAUDE.md.
let claude: ClaudeBrain | undefined;
if (env.PROF_IA_CLAUDE !== "off") {
  const cwd = join(tmpdir(), "prof-ia-cerveau");
  mkdirSync(cwd, { recursive: true });
  const systemPromptFile = join(cwd, "prompt-du-prof.txt");
  writeFileSync(systemPromptFile, BRAIN_PROMPT);
  claude = new ClaudeBrain({
    spawn: spawnClaude,
    cwd,
    systemPromptFile,
    checkAuth: claudeLoggedIn,
    ...(env.PROF_IA_CLAUDE_MODEL ? { model: env.PROF_IA_CLAUDE_MODEL } : {}),
    ...(env.PROF_IA_CLAUDE_EFFORT ? { effort: env.PROF_IA_CLAUDE_EFFORT } : {}),
  });
  const brain = claude;
  setInterval(() => brain.closeIdle(), 5 * 60_000).unref();
  // Les sessions Claude ouvertes ne doivent pas survivre au serveur.
  process.on("exit", () => brain.closeAll());
  for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => process.exit(0));
  void brain.available().then((ok) => console.log(ok ? "Cerveau : Claude Code (Gemini en secours)" : "Cerveau : Gemini (Claude Code absent ou non connecté)"));
}

const app = createApp({
  ring,
  ...(claude ? { claude } : {}),
  seances: seanceStore(data("seances/")),
  makeClient: (apiKey) => new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta" } }) as unknown as TokenClient & BrainClient,
});

// Uniquement en local : sinon n'importe quelle machine du réseau pourrait obtenir des jetons sur tes clés.
serve({ fetch: app.fetch, port: PORT, hostname: "127.0.0.1" }, () =>
  console.log(`API sur http://127.0.0.1:${PORT} (${ring.list(Date.now()).length} clé(s) Gemini)`));
