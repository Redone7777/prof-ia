// Contrôle visuel du tableau, isolé : node scripts/shot-board.mjs <dossier captures> [séance.json…]
// Avec des séances : chacune est rouverte (fichier seulement lu), puis capturée telle quelle et en entier.
// Serveur Vite à part (fermé à la fin) et /api simulée : ni séance enregistrée, ni clé lue, ni Gemini.
// Les appels passent par la vraie validation des outils, comme ceux du prof.
import { tmpdir } from "node:os";
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const [out = ".", ...seances] = process.argv.slice(2);
const G = "\\Gamma \\vdash ";
const BOARDS = {
  couleurs: [
    ["write_text", { id: "title", text: "Équation du second degré", style: "title", color: "blue" }],
    ["write_text", { id: "def", text: "Δ = b² − 4ac", style: "keyword", color: "purple" }],
    ["write_step", { id: "s1", number: 1, text: "$x^2 - 4x + 3 = 0$, $x \\neq \\infty$" }],
    ["write_formula", { id: "f", latex: "x = \\frac{4 \\pm 2}{2}", color: "green" }],
    ["write_text", { id: "piege", text: "Piège : Δ < 0", style: "note", color: "red" }],
    ["highlight", { target_id: "s1", kind: "marker" }],
    ["highlight", { target_id: "def", kind: "underline", color: "blue" }],
    ["highlight", { target_id: "f", kind: "circle", color: "green" }],
  ],
  arbres: [
    ["write_derivation", { id: "d", color: "blue", nodes: [
      { id: "r", judgment: `${G}f\\,(g\\,1) : \\tau_3`, rule: "App", premises: ["f", "g1"] },
      { id: "f", judgment: `${G}f : \\tau_2 \\to \\tau_3`, rule: "Var" },
      { id: "g1", judgment: `${G}g\\,1 : \\tau_2`, rule: "App", premises: ["g", "n"] },
      { id: "g", judgment: `${G}g : num \\to \\tau_2`, rule: "Var" },
      { id: "n", judgment: `${G}1 : num`, rule: "Num" },
    ] }],
    ["draw_tree", { id: "ast", nodes: [
      { id: "e", label: "let", children: ["x", "v", "b"] }, { id: "x", label: "x" }, { id: "v", label: '"hello"' },
      { id: "b", label: "^", children: ["x1", "x2"] }, { id: "x1", label: "x" }, { id: "x2", label: "x" },
    ] }],
    ["highlight", { target_id: "ast", kind: "marker", color: "green" }],
  ],
  sql: [
    ["write_text", { id: "title", text: "Les index SQL", style: "title", color: "blue" }],
    ["write_step", { id: "s1", number: 1, text: "Sans index : lire toute la table" }],
    ["write_code", { id: "c", code: "CREATE INDEX idx_user\nON users(email);", language: "sql" }],
    ["write_text", { id: "n", text: "idx_user : raccourci vers email", style: "note", color: "green" }],
    ["highlight", { target_id: "c", kind: "marker" }],
  ],
  largeurs: [
    ["write_code", { id: "c1", code: 'let x = "hello" in x^x', language: "ocaml" }],
    ["write_step", { id: "s1", number: 1, text: 'Ambiguïté : let x = "hello" in (x^x)  ou  (let x = "hello" in x)^x ?' }],
    ["write_text", { id: "k", text: "Priorité : concaténation (^) > let ... in", style: "keyword", color: "green" }],
    ["write_code", { id: "c2", code: 'fun (f : Str -> Num) => f "test"', language: "ocaml" }],
    ["write_step", { id: "s2", number: 2, text: "Le corps du let contient toute la suite : l'opérateur ^ est donc calculé avant, car il est plus prioritaire (sauf avec des parenthèses)" }],
  ],
  schemas: [
    ["draw_diagram", { id: "petri", nodes: [{ id: "p1", label: "P1 ●", shape: "circle" }, { id: "t", label: "T1" }, { id: "p2", label: "P2", shape: "circle" }], edges: [{ from: "p1", to: "t" }, { from: "t", to: "p2" }] }],
    ["draw_diagram", { id: "auto", color: "purple", nodes: [{ id: "q0", label: "q0", shape: "circle" }, { id: "q1", label: "q1 (final)", shape: "double_circle" }], edges: [{ from: "q0", to: "q1", label: "a" }, { from: "q1", to: "q1", label: "b" }] }],
  ],
};

const vite = await createServer({
  server: { port: 5199, strictPort: true, proxy: {}, hmr: false },
  cacheDir: join(tmpdir(), "prof-ia-vite-shot"),
  logLevel: "error",
});
let browser;
let failures = 0;
const fail = (msg) => { failures++; console.log("ÉCHEC", msg); };
try {
  await vite.listen();
  const { parseToolCall } = await vite.ssrLoadModule("/shared/tools.ts");
  const { checkCommand } = await vite.ssrLoadModule("/src/tutor/toolGate.ts");
  browser = await chromium.launch({ channel: "msedge" });
  const jobs = seances.length ? seances.map((f) => [basename(f, ".json"), [], JSON.parse(readFileSync(f, "utf8")).board]) : Object.entries(BOARDS);
  for (const [name, calls, saved] of jobs) {
    const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
    page.on("pageerror", (e) => fail(`${name} : ${e.message}`));
    await page.route((url) => url.pathname.startsWith("/api/"), (route) =>
      route.fulfill({ json: route.request().method() === "GET" ? [] : { ok: true } }));
    await page.goto("http://localhost:5199/");
    await page.waitForFunction(() => window.__engine, null, { timeout: 60000 });
    if (saved) {
      await page.evaluate((b) => window.__engine.restore(b), saved);
      await page.waitForTimeout(500);
      await page.locator(".board").screenshot({ path: join(out, `board-${name}-ouverture.png`) });
    }
    const known = new Set();
    for (const [tool, args] of calls) {
      const parsed = parseToolCall(tool, args);
      const refused = parsed.ok ? checkCommand(parsed.command, known) : parsed.error;
      if (refused) { fail(`${name}/${tool} refusé : ${refused}`); continue; }
      known.add(args.id);
      const r = await page.evaluate((c) => window.__engine.apply(c), parsed.command);
      if (!r.ok) fail(`${name}/${tool} : ${r.error}`);
    }
    // Aucun texte ne dépasse de son cadre (code, mot-clé), avec les vraies polices.
    const over = await page.evaluate(() => {
      const els = window.__engine.snapshot().elements.filter((e) => !e.isDeleted);
      return els.filter((t) => t.type === "text" && els.some((f) => f.type === "rectangle" && f.strokeColor !== "transparent" && !t.containerId && f.customData?.boardId === t.customData?.boardId
        && t.x >= f.x && t.x < f.x + f.width && t.y >= f.y && t.y < f.y + f.height && t.x + t.width > f.x + f.width)).map((t) => t.text);
    });
    for (const t of over) fail(`${name} : texte hors de son cadre : ${t}`);
    await page.locator(".excalidraw").first().focus(); // sinon le raccourci est ignoré
    if (saved) {
      await page.setViewportSize({ width: 1500, height: 2400 });
      await page.waitForTimeout(500); // Excalidraw prend la nouvelle taille
    }
    await page.keyboard.press("Shift+1"); // tout le tableau à l'écran
    // Capture quand l'image ne bouge plus (recadrage animé, polices chargées).
    await page.evaluate(() => document.fonts.ready);
    const path = join(out, `board-${name}.png`);
    let last = null, stable = false;
    for (let i = 0; i < 40 && !stable; i++) {
      const shot = await page.locator(".board").screenshot({ path });
      stable = !!last && shot.equals(last);
      last = shot;
    }
    if (!stable) fail(`${name} : l'image ne se stabilise pas`);
    console.log(name, ":", await page.evaluate(() => window.__engine.items().map((i) => i.summary).join(" | ")));
    await page.close();
  }
} finally {
  await browser?.close();
  await vite.close();
}
console.log(failures ? `${failures} échec(s)` : "tout est dessiné");
process.exit(failures ? 1 : 0);
