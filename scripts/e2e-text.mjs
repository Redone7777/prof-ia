// Test réel : pose une question écrite à Gemini Live et observe tableau + transcription.
// node scripts/e2e-text.mjs <dossier-captures> ["question"] [secondes]
import { chromium } from "playwright-core";
const out = process.argv[2] ?? ".";
const question = process.argv[3] ?? "Résous l'équation 2x² − 8x + 6 = 0, étape par étape.";
const seconds = Number(process.argv[4] ?? 40);
const browser = await chromium.launch({ channel: "msedge", args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const logs = [];
page.on("pageerror", (e) => logs.push(`PAGEERR ${e.message}`));
page.on("console", (m) => ["error", "warning"].includes(m.type()) && logs.push(`${m.type()} ${m.text()}`));
await page.goto("http://localhost:5173/");
await page.getByLabel("Écrire une question").fill(question);
await page.getByRole("button", { name: "Envoyer", exact: true }).click();
const t0 = Date.now();
for (let i = 1; i <= seconds / 5; i++) {
  await page.waitForTimeout(5000);
  const status = await page.getByTestId("status").getAttribute("data-status");
  const items = await page.locator("[data-testid=items] li").count();
  console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${status} | éléments: ${items}`);
  if (i === 2) await page.screenshot({ path: `${out}/e2e-10s.png` });
}
await page.screenshot({ path: `${out}/e2e-end.png` });
console.log("--- MESSAGES ---\n" + (await page.getByTestId("messages").innerText()).slice(0, 2500));
console.log("--- TABLEAU ---\n" + (await page.getByTestId("items").innerText()));
console.log("--- ERREURS ---\n" + (logs.filter((l) => !l.includes("unload")).join("\n") || "aucune"));
await browser.close();
