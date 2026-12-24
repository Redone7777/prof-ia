// Historique des séances, sans Gemini : node scripts/e2e-seances.mjs [dossier captures]
// Serveurs à part et séances dans un dossier temporaire : les tiennes ne sont ni lues ni modifiées.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { createApp } from "../server/app.ts";
import { KeyRing } from "../server/keyring.ts";
import { seanceStore } from "../server/seances.ts";

const out = process.argv[2];
let failures = 0;
const check = (ok, what) => { if (!ok) failures++; console.log(ok ? "ok   " : "ÉCHEC", what); };
async function until(cond, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}

const dir = mkdtempSync(join(tmpdir(), "prof-ia-seances-"));
const store = seanceStore(join(dir, "seances"));
const app = createApp({ ring: new KeyRing(join(dir, "keys.json"), []), seances: store, makeClient: () => { throw new Error("pas de Gemini ici"); } });
const api = serve({ fetch: app.fetch, port: 8798, hostname: "127.0.0.1" });
const vite = await createServer({
  server: { port: 5196, strictPort: true, proxy: { "/api": "http://127.0.0.1:8798" }, hmr: false },
  cacheDir: join(tmpdir(), "prof-ia-vite-seances"),
  logLevel: "error",
});
let browser;
try {
  await vite.listen();
  browser = await chromium.launch({ channel: "msedge" });
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.on("pageerror", (e) => check(false, `erreur de page : ${e.message}`));
  page.setDefaultTimeout(8000);
  const items = () => page.evaluate(() => window.__engine.items().map((i) => i.id).join());
  const titles = async () => (await store.list()).map((s) => s.title);
  const write = (title) => page.evaluate((t) => window.__engine.apply({ type: "write_text", id: "title", text: t, style: "title" }), title);
  const menu = () => page.getByRole("button", { name: /^Séances/ }).click();
  const row = (title) => page.locator(".seances-list li").filter({ hasText: title });

  await page.goto("http://localhost:5196/");
  await page.waitForFunction(() => window.__engine, null, { timeout: 60000 });
  await write("Séance A");
  check(await until(async () => (await titles()).join() === "Séance A"), "une séance s'enregistre toute seule");
  await menu();
  await page.getByRole("button", { name: "Nouvelle", exact: true }).click();
  check(await until(async () => (await items()) === ""), "nouvelle séance : tableau vierge");
  await write("Séance B");
  check(await until(async () => (await titles()).length === 2), "deuxième séance enregistrée");

  await menu();
  await row("Séance A").locator(".seances-row").click();
  check(await until(() => page.evaluate(() => window.__engine.items().some((i) => i.summary.includes("Séance A")))), "rouvrir une séance : son tableau revient");
  await menu();
  await row("Séance B").locator(".seances-row").click();
  check(await until(() => page.evaluate(() => window.__engine.items().some((i) => i.summary.includes("Séance B")))), "retour à la deuxième séance");

  await menu();
  await row("Séance A").getByRole("button", { name: /^Supprimer/ }).click();
  if (out) await page.locator(".keys-panel").screenshot({ path: join(out, "seances-supprimer.png") });
  await page.locator(".seances-cancel").click();
  check((await titles()).length === 2 && await row("Séance A").isVisible(), "annuler : rien n'est supprimé");
  if (out) await page.locator(".keys-panel").screenshot({ path: join(out, "seances-menu.png") });
  await row("Séance A").getByRole("button", { name: /^Supprimer/ }).click();
  await page.getByRole("button", { name: "Supprimer", exact: true }).click();
  check(await until(async () => (await titles()).join() === "Séance B" && (await page.locator(".seances-list li").count()) === 1), "supprimer une ancienne séance : elle seule disparaît");
  check((await items()) === "title", "le tableau ouvert n'a pas bougé");

  // Séance ouverte, avec un enregistrement lent déjà parti : il ne doit pas la faire revenir.
  let sending = false;
  await page.route("**/api/seances/*", async (route) => {
    if (route.request().method() === "PUT") { sending = true; await new Promise((r) => setTimeout(r, 1500)); }
    await route.continue();
  });
  await page.evaluate(() => window.__engine.apply({ type: "write_step", id: "s", number: 1, text: "x" }));
  check(await until(() => sending), "enregistrement en cours au moment de supprimer");
  await row("Séance B").getByRole("button", { name: /^Supprimer/ }).click();
  await page.getByRole("button", { name: "Supprimer", exact: true }).click();
  check(await until(async () => (await titles()).length === 0 && (await items()) === ""), "supprimer la séance ouverte : tableau vierge");
  await page.waitForTimeout(2500); // absence d'événement : plus long que l'enregistrement automatique
  check((await titles()).length === 0, "la séance supprimée ne revient pas");
  await write("Séance C");
  check(await until(async () => (await titles()).join() === "Séance C"), "on peut continuer dans une nouvelle séance");

  // Ce que l'élève dessine lui-même doit aussi être gardé.
  const rectangles = () => page.evaluate(() => window.__engine.snapshot().elements.filter((e) => e.type === "rectangle").length);
  const drawRect = async (x, y) => {
    await page.locator("label:has([data-testid='toolbar-rectangle'])").click();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 120, y + 80, { steps: 6 });
    await page.mouse.up();
  };
  const savedRects = async () => {
    const all = await Promise.all((await store.list()).map((s) => store.get(s.id)));
    return all.map((s) => s.board.elements.filter((e) => e.type === "rectangle" && !e.isDeleted && !e.groupIds?.length).length);
  };
  await drawRect(600, 450);
  if (out) await page.screenshot({ path: join(out, "seances-dessin.png") });
  check(await rectangles() === 1, "dessin de l'élève : le rectangle est au tableau");
  check(await until(async () => (await savedRects()).includes(1), 6000), "dessin de l'élève : il s'enregistre tout seul");
  await menu();
  await page.getByRole("button", { name: /^Nouvelle/ }).click();
  check(await until(async () => (await rectangles()) === 0), "nouvelle séance : tableau vierge");
  await drawRect(500, 350);
  check(await until(async () => (await titles()).length === 2, 6000), "un dessin seul suffit à créer une séance");
  await menu();
  await row("Séance C").locator(".seances-row").click();
  check(await until(async () => (await rectangles()) === 1), "rouvrir la séance : le dessin de l'élève revient");
} catch (err) {
  check(false, err.message.split("\n")[0]);
} finally {
  await browser?.close();
  await vite.close();
  api.close();
}
console.log(failures ? `${failures} échec(s)` : "tout est bon");
process.exit(failures ? 1 : 0);
