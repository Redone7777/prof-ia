// Capture la page de démo du tableau dans Edge : node scripts/shot-demo.mjs <dossier>
import { chromium } from "playwright-core";
const out = process.argv[2] ?? ".";
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto("http://localhost:5173/?demo");
await page.waitForFunction(() => window.__engine);
await page.getByRole("button", { name: "Jouer la démo" }).click();
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/demo-mid.png` });
await page.waitForFunction(() => document.querySelector("[data-testid=demo-log]")?.textContent?.includes("highlight"), null, { timeout: 60000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/demo-end.png` });
console.log("LOG:", await page.getByTestId("demo-log").textContent());
console.log("ERREURS:", errors.length ? errors.join("\n") : "aucune");
await browser.close();
