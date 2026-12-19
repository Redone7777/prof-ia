// Test réel d'interruption : question, puis coupe la parole pendant l'explication.
import { chromium } from "playwright-core";
const out = process.argv[2] ?? ".";
const browser = await chromium.launch({ channel: "msedge", args: ["--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
await page.goto("http://localhost:5173/");
const ask = async (q) => { await page.getByLabel("Écrire une question").fill(q); await page.getByRole("button", { name: "Envoyer", exact: true }).click(); };
const status = async () => (await page.getByTestId("status").getAttribute("data-status")) ?? "";
await ask("Explique-moi comment résoudre 2x² − 8x + 6 = 0 avec le discriminant, sans me poser de question.");
const t0 = Date.now();
const seen = [];
let interruptedAt = 0;
while (Date.now() - t0 < 60000) {
  await page.waitForTimeout(250);
  const s = (await status()).split(" ")[0];
  if (seen[seen.length - 1]?.s !== s) seen.push({ t: ((Date.now() - t0) / 1000).toFixed(1), s });
  const items = await page.locator("[data-testid=items] li").count();
  if (!interruptedAt && s === "explaining" && items >= 3) {
    interruptedAt = Date.now();
    seen.push({ t: ((Date.now() - t0) / 1000).toFixed(1), s: ">>> INTERRUPTION envoyée" });
    await ask("Attends, je n'ai pas compris comment tu passes de l'étape 1 à l'étape 2.");
  }
  if (interruptedAt && Date.now() - interruptedAt > 25000) break;
}
await page.screenshot({ path: `${out}/e2e-interrupt.png` });
console.log(seen.map((x) => `${x.t}s ${x.s}`).join("\n"));
console.log("--- MESSAGES ---\n" + (await page.getByTestId("messages").innerText()).slice(0, 3000));
console.log("--- TABLEAU ---\n" + (await page.getByTestId("items").innerText()));
await browser.close();
