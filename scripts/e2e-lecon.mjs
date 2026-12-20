// Leçon de bout en bout avec une fausse voix et un faux cerveau : node scripts/e2e-lecon.mjs [dossier captures]
// Serveur Vite à part, /api et WebSocket Gemini simulés : aucune séance enregistrée, aucun quota consommé.
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createServer } from "vite";
import { ACKS } from "../src/tutor/speech.ts";

const vite = await createServer({
  server: { port: 5198, strictPort: true, proxy: {}, hmr: false },
  cacheDir: join(tmpdir(), "prof-ia-vite-lecon"),
  logLevel: "error",
});
let browser;
let failures = 0;
const check = (ok, what) => { if (!ok) failures++; console.log(ok ? "ok   " : "ÉCHEC", what); };
const SILENCE = Buffer.alloc(24000 * 2 * 0.3).toString("base64"); // 0,3 s de voix muette
const beat = (say, ...draw) => ({ say, draw });
const text = (id, t) => ({ tool: "write_text", args: { id, text: t, style: "keyword" } });

/** Attend qu'une condition soit vraie (renvoie false après le délai). */
async function until(cond, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}

/** Ouvre l'appli ; `brain(prompt, n)` renvoie les temps de la leçon, ou null si le cerveau est en panne. */
async function scene(brain, { deadSessions = 0 } = {}) {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.on("pageerror", (e) => check(false, `erreur de page : ${e.message}`));
  const prompts = [], heard = [], setups = [];
  let socket;
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/token") return route.fulfill({ json: { token: "auth_tokens/faux", model: "gemini-4-live", keyId: "faux" } });
    if (path === "/api/lesson") {
      prompts.push(route.request().postDataJSON().prompt);
      const beats = await brain(prompts.at(-1), prompts.length);
      return beats ? route.fulfill({ contentType: "text/plain", body: JSON.stringify(beats) }) : route.fulfill({ status: 503, json: { error: "429 RESOURCE_EXHAUSTED" } });
    }
    if (path.endsWith("/failed")) return route.fulfill({ json: { ok: true, next: true } });
    return route.fulfill({ json: route.request().method() === "GET" ? [] : { ok: true } });
  });
  const send = (serverContent) => socket.send(JSON.stringify({ serverContent }));
  const say = (t) => {
    send({ modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: SILENCE } }] } });
    send({ outputTranscription: { text: t } });
  };
  const live = { mute: () => false };
  await page.routeWebSocket(/generativelanguage/, (ws) => {
    socket = ws;
    ws.onMessage((raw) => {
      const m = JSON.parse(String(raw));
      if (m.setup) {
        setups.push(m.setup);
        // Clé sans crédits : refusée avant même l'ouverture (vu en vrai).
        if (setups.length < deadSessions) return ws.close({ code: 1011, reason: "Your prepayment credits are depleted." });
        return ws.send(JSON.stringify({ setupComplete: {} }));
      }
      const t = m.realtimeInput?.text;
      if (t === undefined) {
        // Micro sur une session morte : elle meurt au premier son.
        if (setups.length <= deadSessions) ws.close({ code: 1011, reason: "Your prepayment credits are depleted." });
        return;
      }
      heard.push(t);
      // Dernière session morte : elle meurt en recevant la question, comme en vrai.
      if (setups.length <= deadSessions) return ws.close({ code: 1011, reason: "Your prepayment credits are depleted." });
      // La transcription de Gemini perd parfois la fin d'une phrase (vu en vrai).
      say(t.startsWith("DIS : ") ? t.slice(6).replace(/ \S+$/, "") : "D'accord.");
      if (!live.mute(t)) send({ turnComplete: true });
    });
  });
  await page.goto("http://localhost:5198/");
  await page.waitForFunction(() => window.__engine, null, { timeout: 60000 });
  const ask = async (q) => {
    await page.getByLabel("Écrire une question").fill(q);
    await page.getByRole("button", { name: "Envoyer", exact: true }).click();
  };
  const spoken = () => heard.filter((t) => t.startsWith("DIS : ")).map((t) => t.slice(6)).filter((t) => !ACKS.includes(t));
  const items = () => page.evaluate(() => window.__engine.items().map((i) => i.id));
  return { page, prompts, heard, setups, send, say, live, ask, spoken, items };
}

async function written() {
  const s = await scene(() => [
    beat("Bien sûr ! Un index évite de tout lire.", text("def", "Index = raccourci")),
    beat("Voici comment le créer.", { tool: "write_formula", args: { id: "f", latex: "CREATE INDEX idx_user ON users(email)" } }, { tool: "write_code", args: { id: "c", code: "CREATE INDEX idx_user\nON users(email);", language: "sql" } }),
    beat("Tu veux un exemple ?"),
  ]);
  await s.ask("Explique les index");
  check(await until(() => s.spoken().length === 3), "écrit : les trois phrases sont dites");
  const ack = s.heard[0].slice(6);
  check(ACKS.includes(ack), "écrit : la voix accuse d'abord réception");
  check(s.prompts[0].includes(`« ${ack} »`), "écrit : le cerveau sait ce que la voix vient de dire");
  check(s.spoken()[0] === "Un index évite de tout lire.", "écrit : pas de deuxième « bien sûr »");
  check(!s.setups[0].tools, "écrit : la voix n'a aucun outil");
  check(await until(async () => (await s.items()).join() === "def,c"), "écrit : définition et code au tableau, SQL en formule refusé");
  check(await until(async () => (await s.page.getByTestId("messages").innerText()).includes(`${ack} Un index évite de tout lire. Voici comment le créer. Tu veux un exemple ?`)), "écrit : une leçon = un seul message");
  check(await until(async () => (await s.page.getByTestId("status").getAttribute("data-status")) === "listening"), "écrit : à la fin, le prof écoute");
}

async function oral() {
  const s = await scene(() => [beat("Voilà l'arbre.", text("arbre", "Arbre B"))]);
  await s.ask("Salut");
  check(await until(async () => (await s.page.getByTestId("messages").innerText()).includes("D'accord.")) && s.heard.join() === "ÉLÈVE : Salut" && s.prompts.length === 0, "« salut » : une seule IA répond");
  s.send({ inputTranscription: { text: "Comment ça marche" } });
  s.say("Bonne question.");
  s.send({ turnComplete: true });
  s.send({ inputTranscription: { text: " exactement ?" } });
  check(await until(() => s.spoken().at(-1) === "Voilà l'arbre."), "oral : la question parlée déclenche une leçon");
  check(s.prompts.at(-1).endsWith("Comment ça marche exactement ?"), "oral : la question arrive entière au cerveau");
  check(s.prompts.at(-1).includes("« Bonne question. »"), "oral : le cerveau sait ce que la voix vient de dire");
  check(await until(async () => (await s.items()).join() === "arbre"), "oral : le tableau se remplit");
  await until(async () => (await s.page.getByTestId("status").getAttribute("data-status")) === "listening");
  s.send({ inputTranscription: { text: "Merci beaucoup !" } });
  s.say("Avec plaisir !");
  s.send({ turnComplete: true });
  await new Promise((r) => setTimeout(r, 2500)); // absence d'événement : plus long que le délai de fin de question
  check(s.prompts.length === 1 && s.spoken().length === 1, "« merci » à l'oral : une seule IA répond");
}

async function thinking() {
  let answer;
  const s = await scene(() => new Promise((r) => { answer = () => r([beat("Un.")]); }));
  const chat = s.page.getByTestId("messages").getByText("Le prof réfléchit");
  const board = s.page.locator(".board").getByText("Le prof réfléchit");
  check(!(await chat.isVisible()), "réflexion : rien tant qu'aucune question n'est posée");
  await s.ask("Explique");
  const ack = () => s.page.getByTestId("messages").innerText().then((t) => ACKS.some((a) => t.includes(a)));
  check(await until(async () => (await ack()) && (await chat.isVisible()) && (await board.isVisible())), "réflexion : visible dans la conversation et sur le tableau");
  if (process.argv[2]) await s.page.screenshot({ path: join(process.argv[2], "reflexion.png") });
  answer();
  check(await until(async () => s.spoken().length === 1 && !(await chat.isVisible()) && !(await board.isVisible())), "réflexion : disparaît quand l'explication commence");
}

async function stop() {
  const s = await scene(() => [beat("Un."), beat("Deux."), beat("Trois.")]);
  s.live.mute = (t) => t === "DIS : Deux.";
  await s.ask("Compte");
  await until(() => s.spoken().length === 2);
  s.send({ interrupted: true });
  s.send({ turnComplete: true });
  s.send({ inputTranscription: { text: "Arrête, arrête." } });
  s.say("D'accord.");
  s.send({ turnComplete: true });
  await new Promise((r) => setTimeout(r, 8000)); // absence d'événement : plus long que le délai de reprise
  check(s.spoken().length === 2 && s.prompts.length === 1, "« arrête » : le prof se tait et ne repart pas");
}

async function noise() {
  const s = await scene(() => [beat("Un.", text("a", "A")), beat("Deux.")]);
  let cut = true;
  s.live.mute = (t) => t === "DIS : Un." && cut;
  await s.ask("Compte");
  await until(() => s.spoken().length === 1);
  cut = false;
  s.send({ interrupted: true });
  s.send({ turnComplete: true });
  check(await until(() => s.spoken().join() === "Un.,Un.,Deux."), "bruit : le prof reprend la phrase coupée, puis la suite");
  check(await until(async () => /^[^]*Un\.(?![^]*Un\.)[^]*Deux\./.test(await s.page.getByTestId("messages").innerText())), "bruit : la phrase redite ne s'affiche qu'une fois");
}

async function keySwitch() {
  const s = await scene(() => [beat("Un.", text("a", "A"))], { deadSessions: 2 });
  await s.ask("Explique");
  check(await until(() => s.spoken().join() === "Un."), "clés sans crédits : la question survit aux bascules");
  check(ACKS.includes(s.heard[0].slice(6)) && s.heard.join() === `${s.heard[0]},${s.heard[0]},DIS : Un.` && s.prompts.length === 1, "clés sans crédits : une seule leçon, accusé de réception sur la bonne session");
  check((await s.page.getByTestId("messages").innerText()).split("Explique").length === 2, "clés sans crédits : la question s'affiche une fois");
  check((await s.page.getByTestId("messages").innerText()).split(s.heard[0].slice(6)).length === 2, "clés sans crédits : l'accusé de réception s'affiche une fois");
}

async function keySwitchMic() {
  const s = await scene(() => [beat("Un.")], { deadSessions: 2 });
  await s.page.getByRole("button", { name: "Activer le micro" }).click();
  check(await until(() => s.page.getByRole("button", { name: "Couper le micro" }).isVisible()), "clés sans crédits : le micro s'active quand même");
}

async function broken() {
  const s = await scene(() => null);
  await s.ask("Explique");
  check(await until(() => /n'arrive pas à réfléchir/.test(s.spoken()[0] ?? "")), "cerveau en panne : le prof le dit");
  check(await s.page.getByRole("alert").innerText().then((t) => /Quota Gemini épuisé/.test(t)), "cerveau en panne : message clair affiché");
}

try {
  await vite.listen();
  browser = await chromium.launch({ channel: "msedge", args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
  await written(); // seul d'abord : Vite prépare ses dépendances au premier chargement
  await Promise.all([oral(), thinking(), stop(), noise(), keySwitch(), keySwitchMic(), broken()]);
} finally {
  await browser?.close();
  await vite.close();
}
console.log(failures ? `${failures} échec(s)` : "tout est bon");
process.exit(failures ? 1 : 0);
