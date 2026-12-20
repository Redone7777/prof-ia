// Historique des séances, sans Gemini : node scripts/e2e-seances.mjs <dossier captures>
import { chromium } from "playwright-core";
const out = process.argv[2] ?? ".";
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
page.on("pageerror", (e) => console.log("PAGEERR", e.message));
const ids = async () => (await page.evaluate(() => fetch("/api/seances").then((r) => r.json()))).map((s) => s.id);
const items = () => page.evaluate(() => window.__engine.items().map((i) => i.id));
await page.goto("http://localhost:5173/");
await page.waitForFunction(() => window.__engine, null, { timeout: 30000 });
const before = await ids();

await page.evaluate(async () => {
  const e = window.__engine;
  e.apply({ type: "write_text", id: "title", text: "Exercice 1 : x² = 4", style: "title" });
  e.apply({ type: "write_step", id: "step-1", number: 1, text: "x = $\\pm 2$" });
  e.apply({ type: "new_section" });
  e.apply({ type: "write_text", id: "title", text: "Exercice 2 : LTL", style: "title" });
  await e.apply({ type: "write_step", id: "step-1", number: 1, text: "t_0 \\rightarrow t_1" });
});
console.log("séance A :", (await items()).join(", "));
await page.waitForTimeout(3500);
await page.screenshot({ path: `${out}/seance-A.png` });
const afterA = (await ids()).filter((id) => !before.includes(id));
console.log("enregistrée :", afterA.length === 1 ? "oui" : `NON (${afterA.length})`);

await page.getByRole("button", { name: /Séances/ }).click();
await page.getByRole("button", { name: "Nouvelle", exact: true }).click();
await page.waitForTimeout(500);
console.log("nouvelle séance, tableau :", (await items()).length === 0 ? "vierge" : "PAS VIERGE");
await page.evaluate(() => window.__engine.apply({ type: "write_step", id: "s", number: 1, text: "séance B" }));
await page.waitForTimeout(3500);

await page.getByRole("button", { name: /Séances/ }).click();
await page.waitForTimeout(300);
await page.locator(".keys-panel").screenshot({ path: `${out}/seances-menu.png` });
const created = (await ids()).filter((id) => !before.includes(id));
console.log("séances créées :", created.length);
await page.locator(".seances-row:not(.current)").first().click();
await page.waitForTimeout(800);
console.log("séance A rouverte :", (await items()).join(", "));
await page.screenshot({ path: `${out}/seance-A-rouverte.png` });
console.log("IDS_CREES", created.join(" "));
await browser.close();
