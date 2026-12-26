import { writeFileSync } from "node:fs";
// Leçon de bout en bout avec une fausse voix et un faux cerveau : node scripts/e2e-lecon.mjs [dossier captures]
// Serveur Vite à part, /api et WebSocket Gemini simulés : aucune séance enregistrée, aucun quota consommé.
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const vite = await createServer({
  server: { port: 5198, strictPort: true, proxy: {}, hmr: false },
  cacheDir: join(tmpdir(), "prof-ia-vite-lecon"),
  logLevel: "error",
});
let browser;
let failures = 0;
const check = (ok, what) => { if (!ok) failures++; console.log(ok ? "ok   " : "ÉCHEC", what); };
const silence = (seconds) => Buffer.alloc(24000 * 2 * seconds).toString("base64"); // voix muette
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
  const bodies = [];
  const claudeModel = [];
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  page.on("pageerror", (e) => check(false, `erreur de page : ${e.message}`));
  const prompts = [], heard = [], setups = [];
  let socket;
  await page.route((url) => url.pathname.startsWith("/api/"), async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/token") return route.fulfill({ json: { token: "auth_tokens/faux", model: "gemini-4-live", keyId: "faux" } });
    if (path === "/api/lesson") {
      const body = route.request().postDataJSON();
      // Ce que lirait un cerveau sans mémoire : la conversation, puis la question.
      prompts.push(body.history ? `${body.history}\n\n${body.prompt}` : body.prompt);
      bodies.push(body);
      const beats = await brain(prompts.at(-1), prompts.length);
      return beats ? route.fulfill({ contentType: "text/plain", headers: { "X-Prof-Brain": "claude" }, body: JSON.stringify(beats) }) : route.fulfill({ status: 503, json: { error: "429 RESOURCE_EXHAUSTED" } });
    }
    if (path.endsWith("/failed")) return route.fulfill({ json: { ok: true, next: true } });
    if (path === "/api/claude" && route.request().method() === "POST") {
      claudeModel.push(route.request().postDataJSON().model);
      return route.fulfill({ json: { model: claudeModel.at(-1) } });
    }
    if (path === "/api/claude") return route.fulfill({ json: { status: "connected", plan: "pro", model: "sonnet" } });
    return route.fulfill({ json: route.request().method() === "GET" ? [] : { ok: true } });
  });
  const live = { mute: () => false, seconds: 0.3 };
  const send = (serverContent) => socket.send(JSON.stringify({ serverContent }));
  const say = (t) => {
    send({ modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: silence(live.seconds) } }] } });
    send({ outputTranscription: { text: t } });
  };
  await page.routeWebSocket(/generativelanguage/, (ws) => {
    socket = ws;
    ws.onMessage((raw) => {
      const m = JSON.parse(String(raw));
      if (m.setup) {
        setups.push(m.setup);
        // Clé sans crédits : refusée avant même l'ouverture (vu en vrai).
        if (setups.length < deadSessions) return ws.close({ code: 1011, reason: "Your prepayment credits are depleted." });
        live.openedAt = Date.now();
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
  const spoken = () => heard.filter((t) => t.startsWith("DIS : ")).map((t) => t.slice(6));
  const items = () => page.evaluate(() => window.__engine.items().map((i) => i.id));
  const listening = (ms) => until(async () => (await page.getByTestId("status").getAttribute("data-status")) === "listening", ms);
  const raw = (m) => socket.send(JSON.stringify(m));
  const close = (code, reason) => socket.close({ code, reason });
  return { claudeModel, bodies, listening, page, prompts, heard, setups, send, say, live, ask, spoken, items, raw, close };
}

async function written() {
  const s = await scene(() => [
    beat("Un index évite de tout lire.", text("def", "Index = raccourci")),
    beat("Voici comment le créer.", { tool: "write_formula", args: { id: "f", latex: "CREATE INDEX idx_user ON users(email)" } }, { tool: "write_code", args: { id: "c", code: "CREATE INDEX idx_user\nON users(email);", language: "sql" } }),
    beat("Tu veux un exemple ?"),
  ]);
  await s.ask("Explique les index");
  check(await until(() => s.spoken().length === 3), "écrit : les trois phrases sont dites");
  check(s.heard.every((t) => t.startsWith("DIS : ")), "écrit : pas de phrase d'attente, le prof commence par l'explication");
  check(!s.setups[0].tools, "écrit : la voix n'a aucun outil");
  check(await until(async () => (await s.items()).join() === "def,c"), "écrit : définition et code au tableau, SQL en formule refusé");
  check(await until(async () => (await s.page.getByTestId("messages").innerText()).includes(`Un index évite de tout lire. Voici comment le créer. Tu veux un exemple ?`)), "écrit : une leçon = un seul message");
  s.prompts.length = 0;
  await s.ask("J'ai rien compris");
  check(await until(async () => (await s.items()).join() === "def,c,def-2,c-2"), "écrit : une réexplication s'écrit à la suite, sans remplacer l'ancienne");
  check(await until(async () => (await s.page.getByTestId("status").getAttribute("data-status")) === "listening"), "écrit : à la fin, le prof écoute");
}

async function oral() {
  const s = await scene((_p, n) => (n === 1 ? [beat("Bonjour !")] : [beat("Voilà l'arbre.", text("arbre", "Arbre B"))]));
  await s.ask("Salut");
  await until(() => s.spoken().length === 1);
  s.send({ inputTranscription: { text: "Comment ça marche" } });
  s.say("Bonne question.");
  s.send({ turnComplete: true });
  s.send({ inputTranscription: { text: " exactement ?" } });
  check(await until(() => s.spoken().at(-1) === "Voilà l'arbre."), "oral : la question parlée déclenche une leçon");
  check(s.prompts.at(-1).endsWith("Comment ça marche exactement ?"), "oral : la question arrive entière au cerveau");
  check(!(await s.page.getByTestId("messages").innerText()).includes("Bonne question"), "oral : la voix ne répond pas d'elle-même");
  check(await until(async () => (await s.items()).join() === "arbre"), "oral : le tableau se remplit");
}

async function thinking() {
  let answer;
  const s = await scene(() => new Promise((r) => { answer = () => r([beat("Un.")]); }));
  const chat = s.page.getByTestId("messages").getByText("Le prof réfléchit");
  const board = s.page.locator(".board").getByText("Le prof réfléchit");
  check(!(await chat.isVisible()), "réflexion : rien tant qu'aucune question n'est posée");
  await s.ask("Explique");
  check(await until(async () => (await chat.isVisible()) && (await board.isVisible())), "réflexion : visible dans la conversation et sur le tableau");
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

const LONG = 30; // phrase reçue d'un coup, mais longue à écouter
const COUNT = () => [beat("Un.", text("a", "A")), beat("Deux.", text("b", "B"))];

async function stopButton() {
  const s = await scene((_p, n) => (n === 1 ? COUNT() : [beat("Suite.")]));
  const button = s.page.getByRole("button", { name: /^Arrêter/ });
  check(!(await button.isVisible()), "bouton Arrêter : absent quand le prof ne parle pas");
  s.live.seconds = LONG;
  await s.ask("Compte");
  await until(() => s.spoken().length === 1);
  check(await until(() => button.isVisible()), "bouton Arrêter : visible pendant que le prof parle");
  if (process.argv[2]) await s.page.screenshot({ path: join(process.argv[2], "arreter.png") });
  await button.click();
  check(await s.listening(5000), "bouton Arrêter : la voix se coupe au milieu de la phrase");
  check(!(await button.isVisible()) && s.spoken().length === 1, "bouton Arrêter : la suite n'est pas dite");
  s.live.seconds = 0.3;
  await s.ask("Continue");
  check(await until(() => s.spoken().at(-1) === "Suite.") && /Un\.[^]*Deux\./.test(s.prompts[1]), "après un arrêt : « continue » repart de ce qui restait à dire");
}

async function stopWhileThinking() {
  const s = await scene((_p, n) => (n === 1 ? new Promise((r) => setTimeout(() => r(COUNT()), 1500)) : [beat("Suite.")]));
  await s.ask("Compte");
  await until(() => s.prompts.length === 1);
  await s.page.keyboard.press("Escape");
  check(await s.listening(5000) && !(await s.page.getByTestId("messages").getByText("Le prof réfléchit").isVisible()), "Échap : arrête aussi le prof qui réfléchit");
  await new Promise((r) => setTimeout(r, 2500)); // absence d'événement : la réponse du cerveau arrive après 1,5 s
  check(s.spoken().length === 0, "Échap : la réponse arrivée trop tard n'est pas dite");
}

async function stopByVoice() {
  const s = await scene(COUNT);
  s.live.seconds = LONG;
  s.ask("Salut");
  await until(() => s.spoken().length === 1);
  s.send({ inputTranscription: { text: "Comment ça marche ?" } });
  check(await until(() => s.prompts.length === 2, 5000), "oral : parler coupe une phrase déjà reçue en entier");
  await until(() => s.spoken().length === 2);
  s.send({ inputTranscription: { text: "Arrête." } });
  check(await s.listening(6000), "oral : « arrête » coupe la première phrase de la réponse");
  await new Promise((r) => setTimeout(r, 2500)); // absence d'événement : plus long que l'envoi d'une question
  check(s.prompts.length === 2 && s.spoken().length === 2, "oral : « arrête » ne relance pas la question d'avant");
}

async function cutByWriting() {
  const s = await scene((_p, n) => (n === 1 ? COUNT() : [beat("Autre.")]));
  s.live.seconds = LONG;
  await s.ask("Compte");
  await until(() => s.spoken().length === 1);
  await s.ask("Non, autre chose");
  check(await until(() => s.spoken().at(-1) === "Autre.", 5000), "écrit : une nouvelle question coupe la phrase en cours");
}

async function fluid() {
  const s = await scene(() => [beat("Un."), beat("Deux."), beat("Trois.")]);
  s.live.seconds = 4; // chaque phrase dure 4 s
  const t0 = Date.now();
  await s.ask("Compte");
  await until(() => s.spoken().length === 1);
  const first = Date.now();
  check(await until(() => s.spoken().length === 2, 6000), "fluidité : la deuxième phrase est dite");
  const gap = (Date.now() - first) / 1000;
  check(gap < 4, `fluidité : la phrase suivante est demandée avant la fin de la précédente (${gap.toFixed(1)} s après, pour 4 s de voix)`);
  check(await until(() => s.spoken().length === 3, 8000) && s.spoken().join() === "Un.,Deux.,Trois.", "fluidité : toutes les phrases, dans l'ordre, une seule fois");
  void t0;
}

async function noiseKeepsDrawings() {
  const s = await scene(() => [
    beat("Un.", text("a", "Premier")),
    beat("Deux.", text("b", "Deuxième")),
    beat("Trois.", text("c", "Troisième")),
    beat("Quatre.", text("d", "Quatrième")),
  ]);
  s.live.seconds = 3;
  await s.ask("Compte");
  await until(() => s.spoken().length === 3, 12000); // « Trois. » se prépare pendant la fin de « Deux. »
  s.send({ interrupted: true }); // un bruit coupe le prof (micro sans casque)
  check(await until(async () => (await s.items()).join() === "a,b,c,d", 30000), `bruit : les dessins abandonnés sont refaits quand le prof reprend (${(await s.items()).join()})`);
}

/** La session vocale se termine en pleine leçon : le prof continue sans que l'élève ait rien à faire. */
async function sessionEnds(name, end) {
  const s = await scene(() => ["a", "b", "c", "d", "e"].map((id) => beat(`Phrase ${id}.`, text(id, id.toUpperCase()))));
  s.live.seconds = 4;
  await s.ask("Compte");
  await until(() => s.live.openedAt && Date.now() - s.live.openedAt > 10500, 20000); // la session vit depuis plus de 10 s
  check(s.spoken().length < 5, `${name} : la coupure tombe en pleine leçon`);
  end(s);
  check(await until(() => s.setups.length === 2, 10000), `${name} : une nouvelle session s'ouvre toute seule`);
  check(await until(() => s.spoken().at(-1) === "Phrase e.", 30000), `${name} : le prof va jusqu'au bout de la leçon (${s.spoken().join(" ")})`);
  check(await until(async () => (await s.items()).join() === "a,b,c,d,e"), `${name} : tous les dessins sont faits (${(await s.items()).join()})`);
  check(!(await s.page.getByRole("alert").isVisible()), `${name} : aucune erreur affichée`);
  check(await s.listening(10000), `${name} : à la fin, le prof écoute`);
}

async function library() {
  const s = await scene(() => [beat("Un.")]);
  await s.page.getByTitle("Bibliothèque").first().click();
  check(await until(async () => (await s.page.locator(".library-unit").count()) === 104), `bibliothèque : personnages et éléments d'interface proposés à l'élève (${await s.page.locator(".library-unit").count()})`);
}

async function claudeMenu() {
  const s = await scene(() => [beat("Un.")]);
  await s.page.getByRole("button", { name: /Clés API/ }).click();
  const row = s.page.getByTestId("claude-status");
  check(await until(async () => /Claude Code.*Abonnement Pro.*Connecté/.test((await row.textContent().catch(() => "")) ?? "")), "menu Clés API : on voit que Claude Code est connecté, avec l'abonnement");
  const radio = (name) => s.page.getByRole("radio", { name: new RegExp(name) });
  check(await radio("Sonnet").getAttribute("aria-checked") === "true", "menu Clés API : Sonnet est le modèle choisi par défaut");
  check(await radio("Opus").count() === 0, "menu Clés API : Opus n'est jamais proposé");
  await radio("Haiku").click();
  check(await until(async () => s.claudeModel.at(-1) === "haiku" && await radio("Haiku").getAttribute("aria-checked") === "true"), "menu Clés API : on passe à Haiku d'un clic");
  if (process.argv[2]) await s.page.locator(".keys-panel").screenshot({ path: join(process.argv[2], "cles-claude.png") });
}

async function studentDrawing() {
  const s = await scene(() => [beat("Voyons ta réponse.", { tool: "write_step", args: { id: "s1", number: 1, text: "On vérifie" } })]);
  const tool = (name) => s.page.locator(`label:has([data-testid='toolbar-${name}'])`).click();
  await tool("rectangle");
  await s.page.mouse.move(300, 250);
  await s.page.mouse.down();
  await s.page.mouse.move(520, 420, { steps: 6 });
  await s.page.mouse.up();
  await tool("text");
  await s.page.mouse.click(330, 300);
  await s.page.locator(".excalidraw-textEditorContainer textarea").waitFor();
  await s.page.keyboard.type("x = 3 ?");
  await s.page.keyboard.press("Escape");
  check(await until(() => s.page.evaluate(() => window.__engine.studentNotes().includes("texte : x = 3 ?"))), "dessins de l'élève : le texte écrit au tableau est bien là");
  await s.ask("C'est juste ?");
  await until(() => s.bodies.length === 1);
  const body = s.bodies[0] ?? {};
  check(/x = 3 \?/.test(body.prompt ?? "") && /1 rectangle/.test(body.prompt ?? ""), "dessins de l'élève : le prof sait ce qu'il a écrit et dessiné");
  check(typeof body.board === "string" && Buffer.from(body.board, "base64").subarray(0, 2).toString("hex") === "ffd8", "dessins de l'élève : le prof reçoit une image du tableau");
  check(body.deep === true, "dessins de l'élève : le prof prend le temps de réfléchir");
  check(await until(() => s.page.evaluate(() => window.__engine.items().some((i) => i.id === "s1"))), "dessins de l'élève : le prof écrit sa réponse");
  const placed = await s.page.evaluate(() => {
    const els = window.__engine.snapshot().elements;
    const mine = els.filter((e) => !e.customData?.boardId);
    const step = window.__engine.items().find((i) => i.id === "s1").box;
    return { step: step.y, mine: Math.max(...mine.map((e) => e.y + e.height)) };
  });
  check(placed.step > placed.mine, `dessins de l'élève : le prof écrit en dessous, pas par-dessus (${Math.round(placed.step)} > ${Math.round(placed.mine)})`);
  if (process.argv[2]) await s.page.screenshot({ path: join(process.argv[2], "dessin-eleve.png") });
  if (process.argv[2] && body.board) writeFileSync(join(process.argv[2], "dessin-eleve-envoye.jpg"), Buffer.from(body.board, "base64"));
  await s.ask("Et maintenant ?");
  await until(() => s.bodies.length === 2);
  check(s.bodies[1] && !s.bodies[1].board && /x = 3 \?/.test(s.bodies[1].prompt), "dessins inchangés : l'image n'est pas renvoyée, le résumé si");
  check(typeof s.bodies[0]?.seance === "string" && s.bodies[0].seance === s.bodies[1]?.seance, "séance : chaque question dit au serveur quelle séance est en cours (une session Claude par séance)");
  check(/C'est juste \?/.test(s.bodies[1]?.history ?? "") && !/C'est juste \?/.test(s.bodies[1]?.prompt ?? ""), "conversation : envoyée à part, pour qu'une session Claude ne la reçoive pas deux fois");
  check(await until(() => s.page.getByTestId("brain").textContent().then((t) => t === "Cerveau : Claude", () => false)), "en-tête : on voit quel cerveau a préparé la réponse");
}

async function editMessage() {
  const s = await scene((_p, n) => (n === 1
    ? [beat("La boucle for répète.", text("for", "Boucle for")), beat("Tu veux un exemple ?")]
    : [beat("Un sémaphore compte les places libres.", text("sem", "Sémaphore"))]));
  await s.ask("l'instruction for en Java");
  await until(() => s.spoken().length === 2);
  const messages = s.page.getByTestId("messages");
  await messages.getByText("l'instruction for en Java").hover();
  await s.page.getByRole("button", { name: "Corriger ce message" }).click();
  const box = s.page.getByLabel("Message corrigé");
  check(await box.inputValue() === "l'instruction for en Java", "correction : le message s'ouvre avec son texte");
  await box.press("Escape");
  check(await until(async () => !(await box.isVisible())) && await messages.innerText().then((t) => t.includes("La boucle for répète.")), "correction : Échap annule sans rien changer");
  await messages.getByText("l'instruction for en Java").hover();
  await s.page.getByRole("button", { name: "Corriger ce message" }).click();
  await box.fill("les sémaphores en Java");
  if (process.argv[2]) await s.page.getByRole("complementary", { name: "Conversation" }).screenshot({ path: join(process.argv[2], "correction.png") });
  await box.press("Enter");
  check(await until(() => s.spoken().at(-1) === "Un sémaphore compte les places libres."), "correction : le prof répond à la version corrigée");
  const shown = await messages.innerText();
  check(shown.includes("les sémaphores en Java") && !shown.includes("instruction for") && !shown.includes("La boucle for répète."), "correction : l'ancienne version et sa réponse quittent la conversation");
  const body = s.bodies[1] ?? {};
  check(/« l'instruction for en Java »/.test(body.prompt ?? "") && /les sémaphores en Java$/.test(body.prompt ?? "") && !/La boucle for/.test(body.history ?? ""), "correction : le cerveau sait quoi oublier et ne revoit pas l'ancienne réponse");
  check(await until(async () => (await s.items()).join() === "for,sem"), "correction : le tableau ne s'efface pas, la nouvelle réponse s'écrit à la suite");
}

async function growingDiagram() {
  const node = (id) => ({ id, label: id.toUpperCase() });
  const diagram = (ids) => ({ tool: "draw_diagram", args: { id: "d", direction: "LR", nodes: ids.map(node), edges: ids.slice(1).map((to, i) => ({ from: ids[i], to })) } });
  const s = await scene(() => [beat("Deux.", diagram(["a", "b"])), beat("Trois.", diagram(["a", "b", "c"]))]);
  // Chaque image envoyée à Excalidraw : textes du schéma, opacité et tracé.
  await s.page.evaluate(() => {
    const api = window.__engine.deps.api;
    const update = api.updateScene.bind(api);
    window.__frames = [];
    api.updateScene = (d) => {
      if (d.elements) window.__frames.push(d.elements.filter((e) => e.customData?.boardId === "d" && !e.isDeleted).map((e) => ({ type: e.type, text: e.text, opacity: e.opacity, seed: e.seed })));
      return update(d);
    };
  });
  await s.ask("Montre");
  await until(() => s.spoken().length === 2);
  await until(async () => (await s.page.evaluate(() => window.__frames.at(-1)?.some((e) => e.text === "C" && e.opacity === 100))));
  const frames = await s.page.evaluate(() => window.__frames);
  const grow = frames.findIndex((f) => f.some((e) => e.text === "C"));
  const before = frames[grow - 1] ?? [];
  const at = frames[grow] ?? [];
  const seedOf = (f, t) => f.find((e) => e.text === t)?.seed;
  check(grow > 0 && at.find((e) => e.text === "A")?.opacity === 100 && at.find((e) => e.text === "C")?.opacity < 100, "schéma qui grandit : A reste affiché, seul C apparaît en fondu");
  check(grow > 0 && seedOf(at, "A") === seedOf(before, "A") && at.filter((e) => e.type === "rectangle" && e.opacity === 100).length >= 2, "schéma qui grandit : les anciens nœuds gardent leur tracé, sans redessin");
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
  check(await until(() => s.heard.join() === "DIS : Un.,DIS : Un."), "clés sans crédits : la question survit aux bascules"); // dite à la session morte, puis redite
  check(s.prompts.length === 1, "clés sans crédits : une seule leçon");
  check((await s.page.getByTestId("messages").innerText()).split("Explique").length === 2, "clés sans crédits : la question s'affiche une fois");
  check((await s.page.getByTestId("messages").innerText()).split("Un.").length === 2, "clés sans crédits : la réponse s'affiche une fois");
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
  await Promise.all([oral(), thinking(), stop(), fluid(), noiseKeepsDrawings(), studentDrawing(), library(), claudeMenu(),
    sessionEnds("préavis de fin de session", (s) => s.raw({ goAway: { timeLeft: "10s" } })),
    sessionEnds("session coupée net", (s) => s.close(1011, "Internal error encountered.")), stopButton(), stopWhileThinking(), stopByVoice(), cutByWriting(), editMessage(), growingDiagram(), noise(), keySwitch(), keySwitchMic(), broken()]);
} finally {
  await browser?.close();
  await vite.close();
}
console.log(failures ? `${failures} échec(s)` : "tout est bon");
process.exit(failures ? 1 : 0);
