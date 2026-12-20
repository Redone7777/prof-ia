// Relances automatiques du prof, avec un faux Gemini : node scripts/e2e-relance.mjs
// Serveur Vite à part, /api et WebSocket Gemini simulés : aucune séance enregistrée, aucun quota consommé.
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const vite = await createServer({
  server: { port: 5198, strictPort: true, proxy: {}, hmr: false },
  cacheDir: join(tmpdir(), "prof-ia-vite-relance"),
  logLevel: "error",
});
let browser;
let failures = 0;
const check = (ok, what) => { if (!ok) failures++; console.log(ok ? "ok   " : "ÉCHEC", what); };
const SILENCE = Buffer.alloc(24000 * 2 * 0.3).toString("base64"); // 0,3 s de voix muette

/** Ouvre l'appli avec un prof simulé : `reply(texte reçu, n)` renvoie les messages du serveur. */
async function scene(reply) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.on("pageerror", (e) => check(false, `erreur de page : ${e.message}`));
  await page.route((url) => url.pathname.startsWith("/api/"), (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ json: path === "/api/token" ? { token: "auth_tokens/faux", model: "gemini-live-1", keyId: "faux" } : route.request().method() === "GET" ? [] : { ok: true } });
  });
  const received = [], setups = [], toolResponses = [];
  await page.routeWebSocket(/generativelanguage/, (ws) => {
    const send = (m) => ws.send(JSON.stringify(m));
    ws.onMessage((raw) => {
      const m = JSON.parse(String(raw));
      if (m.setup) {
        setups.push(m.setup);
        return send({ setupComplete: {} });
      }
      for (const r of m.toolResponse?.functionResponses ?? []) toolResponses.push(r);
      const text = m.realtimeInput?.text;
      if (text === undefined) return;
      received.push(text);
      for (const out of reply(text, received.length)) send(out);
    });
  });
  await page.goto("http://localhost:5198/");
  await page.waitForFunction(() => window.__engine, null, { timeout: 60000 });
  const ask = async (text) => {
    await page.getByRole("textbox", { name: /question/i }).or(page.getByPlaceholder(/question/i)).first().fill(text);
    await page.getByRole("button", { name: "Envoyer" }).click();
  };
  return { page, received, setups, toolResponses, ask };
}
const say = (text) => [
  { serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: SILENCE } }] } } },
  { serverContent: { outputTranscription: { text } } },
];
const end = { serverContent: { turnComplete: true } };
const items = (page) => page.evaluate(() => window.__engine.items().map((i) => i.kind));

try {
  await vite.listen();
  browser = await chromium.launch({ channel: "msedge" });

  // 1. Le prof récite ses outils : rappel à l'ordre, puis le tableau se remplit vraiment.
  {
    const { page, received, setups, toolResponses, ask } = await scene((text, n) => n === 1
      ? [...say("Un index évite de tout lire.\n\n*calls write_text*\n\nSans index, c'est long. Tu veux un exemple ?"), end]
      : [{ toolCall: { functionCalls: [{ id: "1", name: "write_code", args: { id: "c", code: "CREATE INDEX idx_user ON users(email);", language: "sql" } }] } }, ...say("Voilà la commande. Tu veux essayer ?"), end]);
    await ask("Explique les index");
    await page.waitForFunction(() => window.__engine.items().length > 0, null, { timeout: 15000 }).catch(() => {});
    check(received.length === 2 && received[1].includes("Rien ne s'est écrit"), "outils récités → rappel à l'ordre");
    check((await items(page)).join() === "write_code", "le code arrive au tableau");
    check(setups[0]?.generationConfig?.thinkingConfig?.thinkingLevel === "MEDIUM", "réflexion MEDIUM demandée à l'ouverture");
    check(toolResponses.length === 1 && !("scheduling" in toolResponses[0]), "réponse d'outil sans scheduling (interdit avec la réflexion)");
    const chat = await page.locator("body").innerText();
    check(!/calls write_text/.test(chat) && chat.includes("Sans index, c'est long."), "conversation sans « *calls … * »");
    await page.waitForTimeout(2500); // absence d'événement : il faut laisser passer le délai de relance
    check(received.length === 2, "pas d'autre relance après la question finale");
    await page.close();
  }
  // 2. « Arrête » : le prof n'est plus relancé.
  {
    const { page, received, ask } = await scene(() => [...say("Ça marche, je m'arrête là."), end]);
    await ask("Arrête arrête");
    await page.getByText("je m'arrête là").waitFor({ timeout: 15000 });
    await page.waitForTimeout(3000);
    check(received.length === 1, "« arrête » → aucune relance");
    await page.close();
  }
  // 3. Explication coupée en plein milieu : la relance marche toujours.
  {
    const { page, received, ask } = await scene((text, n) => n === 1 ? [...say("Le premier opérateur, c'est."), end] : [...say("Et voilà. Tu suis ?"), end]);
    await ask("Explique LTL");
    await page.getByText("Et voilà").waitFor({ timeout: 15000 }).catch(() => {});
    check(received.length === 2 && received[1].includes("Continue ton explication"), "explication inachevée → relance");
    await page.close();
  }
} finally {
  await browser?.close();
  await vite.close();
}
console.log(failures ? `${failures} échec(s)` : "tout est bon");
process.exit(failures ? 1 : 0);
