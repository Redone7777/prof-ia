// Essai réel (consomme du quota Gemini) : node scripts/e2e-reel.mjs <dossier captures> "question" ["question suivante"…]
// Serveurs à part : les clés sont lues sans être modifiées ni affichées, les séances vont dans un dossier temporaire.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { GoogleGenAI } from "@google/genai";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { createApp } from "../server/app.ts";
import { KeyRing } from "../server/keyring.ts";
import { seanceStore } from "../server/seances.ts";

const [out = ".", ...questions] = process.argv.slice(2);
if (questions.length === 0) throw new Error("donne au moins une question");
const MAX_MS = 180_000;

const env = process.env;
const ring = new KeyRing("data/keys.json", [...(env.GEMINI_API_KEYS ?? "").split(","), env.GEMINI_API_KEY ?? "", env.GOOGLE_API_KEY ?? ""]);
await ring.load();
const app = createApp({
  ring,
  seances: seanceStore(mkdtempSync(join(tmpdir(), "prof-ia-seances-"))),
  makeClient: (apiKey) => new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta" } }),
});
const api = serve({ fetch: app.fetch, port: 8799, hostname: "127.0.0.1" });
const vite = await createServer({
  server: { port: 5197, strictPort: true, proxy: { "/api": "http://127.0.0.1:8799" }, hmr: false },
  cacheDir: join(tmpdir(), "prof-ia-vite-reel"),
  logLevel: "error",
});
let browser;
try {
  await vite.listen();
  browser = await chromium.launch({ channel: "msedge", args: ["--autoplay-policy=no-user-gesture-required"] });
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  page.on("pageerror", (e) => console.log("ERREUR PAGE", e.message));
  await page.goto("http://localhost:5197/");
  await page.waitForFunction(() => window.__engine, null, { timeout: 60000 });
  const log = () => page.evaluate(() => window.__tutorLog ?? []);
  for (const [i, question] of questions.entries()) {
    const before = (await log()).length;
    await page.getByLabel("Écrire une question").fill(question);
    await page.getByRole("button", { name: "Envoyer", exact: true }).click();
    // Fin de la leçon : le prof est revenu à l'écoute après avoir reçu des temps, ou une erreur est affichée.
    const end = Date.now() + MAX_MS;
    let quiet = 0;
    while (Date.now() < end && quiet < 4) {
      await page.waitForTimeout(500);
      const status = await page.getByTestId("status").getAttribute("data-status");
      const fresh = (await log()).slice(before);
      if (status === "error") break;
      quiet = status === "listening" && fresh.some((e) => e.what === "beat" || e.what === "lessonError") ? quiet + 1 : 0;
    }
    const fresh = (await log()).slice(before);
    const t0 = fresh.find((e) => e.what === "question")?.t ?? 0;
    console.log(`\n=== ${question}`);
    let lastAudio = null;
    for (const e of fresh) {
      if (e.what === "audio") { if (lastAudio !== "audio") console.log(`${((e.t - t0) / 1000).toFixed(1)}s  (voix)`); lastAudio = "audio"; continue; }
      if (e.what !== "outputTranscript") lastAudio = e.what;
      console.log(`${((e.t - t0) / 1000).toFixed(1)}s  ${e.what}  ${String(e.detail).slice(0, 220)}`);
    }
    await page.screenshot({ path: join(out, `reel-${i + 1}.png`) });
  }
  console.log("\n--- TABLEAU ---\n" + (await page.evaluate(() => window.__engine.items().map((i) => `${i.id} : ${i.summary}`).join("\n"))));
  const alert = page.getByRole("alert");
  if (await alert.count()) console.log("--- ALERTE ---\n" + (await alert.first().innerText()));
  writeFileSync(join(out, "reel-log.json"), JSON.stringify(await log()));
  await page.evaluate(() => window.__engine.finishAnimations());
} finally {
  await browser?.close();
  await vite.close();
  api.close();
}
process.exit(0);
