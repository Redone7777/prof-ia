// Mesure la synchro : quand arrivent l'audio, les appels d'outils et les dessins.
import { chromium } from "playwright-core";
const question = process.argv[2] ?? "Comment je résous 2x² − 8x + 6 = 0 ? Explique sans me poser de question.";
const browser = await chromium.launch({ channel: "msedge", args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
await page.goto("http://localhost:5173/");
await page.getByLabel("Écrire une question").fill(question);
await page.getByRole("button", { name: "Envoyer", exact: true }).click();
await page.waitForTimeout(Number(process.argv[3] ?? 40) * 1000);
const log = await page.evaluate(() => window.__tutorLog ?? []);
const t0 = log[0]?.t ?? 0;
let audioBytes = 0, lastAudio = null;
for (const e of log) {
  if (e.what === "audio") { audioBytes += Number(e.detail); if (lastAudio && e.t - lastAudio < 1500) { lastAudio = e.t; continue; } lastAudio = e.t; }
  const d = e.what === "audio" ? "(début d'une rafale audio)" : e.detail;
  console.log(`${((e.t - t0) / 1000).toFixed(2).padStart(6)}s  lecture=${String(e.audioNow).padStart(6)} fin=${String(e.audioEnd).padStart(6)}  ${e.what.padEnd(16)} ${String(d).slice(0, 90)}`);
}
const seconds = (audioBytes * 3) / 4 / 2 / 24000;
const words = (await page.getByTestId("messages").innerText()).split(/\s+/).length;
console.log(`\nAudio reçu : ${seconds.toFixed(1)} s · transcription ≈ ${words} mots (question comprise) · ≈ ${Math.round(words / (seconds / 60))} mots/min`);
await browser.close();
