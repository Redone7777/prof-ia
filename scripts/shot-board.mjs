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
    ["draw_sequence",{"id":"tcp","actors":[{"id":"c","label":"Client"},{"id":"s","label":"Serveur"}],"messages":[{"from":"c","to":"s","label":"SYN (seq=x)"},{"from":"s","to":"c","label":"SYN-ACK (ack=x+1, seq=y)"},{"from":"c","to":"s","label":"ACK (ack=y+1)"}]}],
    ["draw_diagram",{"id":"net","nodes":[{"id":"a","label":"PC1","group":"LAN 1"},{"id":"b","label":"PC2","group":"LAN 1"},{"id":"r1","label":"Routeur 1","color":"orange"},{"id":"r2","label":"Routeur 2","color":"orange"},{"id":"c","label":"Serveur","group":"LAN 2","color":"green"}],"edges":[{"from":"a","to":"r1","arrow":"none"},{"from":"b","to":"r1","arrow":"none"},{"from":"r1","to":"r2","label":"WAN","arrow":"none"},{"from":"r2","to":"c","arrow":"none"}]}],
  ],
  automates: [
    ["draw_diagram",{"id":"petri","nodes":[{"id":"p1","label":"P1 ●","shape":"circle"},{"id":"t","label":"T1","color":"black"},{"id":"p2","label":"P2","shape":"circle"}],"edges":[{"from":"p1","to":"t"},{"from":"t","to":"p2"}]}],
    ["draw_diagram",{"id":"auto","nodes":[{"id":"q0","label":"q0","shape":"circle"},{"id":"q1","label":"q1","shape":"circle"},{"id":"q2","label":"q2","shape":"double_circle"}],"edges":[{"from":"q0","to":"q0","label":"b"},{"from":"q0","to":"q1","label":"a"},{"from":"q1","to":"q0","label":"b"},{"from":"q1","to":"q2","label":"a"},{"from":"q2","to":"q2","label":"a"},{"from":"q2","to":"q2","label":"b"}]}],
    ["draw_diagram",{"id":"autotd","direction":"TD","nodes":[{"id":"s","label":"Prêt","shape":"circle"},{"id":"e","label":"Élu","shape":"circle","color":"green"}],"edges":[{"from":"s","to":"e","label":"élection"},{"from":"e","to":"s","label":"fin du quantum"},{"from":"e","to":"e","label":"calcule"}]}],
  ],
  decision: [
    ["draw_diagram",{"id":"dec","direction":"TD","nodes":[{"id":"i","label":"Calculer Δ = b² − 4ac"},{"id":"d","label":"Δ > 0 ?","shape":"diamond"},{"id":"o","label":"2 solutions","color":"green"},{"id":"z","label":"Δ = 0 ?","shape":"diamond"},{"id":"u","label":"1 solution","color":"green"},{"id":"x","label":"Aucune","color":"red"}],"edges":[{"from":"i","to":"d"},{"from":"d","to":"o","label":"oui"},{"from":"d","to":"z","label":"non"},{"from":"z","to":"u","label":"oui"},{"from":"z","to":"x","label":"non"}]}],
  ],
  // Écran large (nom en « large- ») : schémas et code à droite du texte qui les annonce.
  "large-trylock": [
    ["write_text",{"id":"titre","text":"Le fonctionnement de tryLock","style":"title"}],
    ["draw_diagram",{"id":"appel","direction":"LR","nodes":[{"id":"t","label":"Thread","color":"blue"},{"id":"l","label":"tryLock()","shape":"diamond","color":"orange"}],"edges":[{"from":"t","to":"l","label":"appelle"}]}],
    ["write_step",{"id":"s1","number":1,"text":"tryLock() renvoie un booléen (vrai / faux)","color":"blue"}],
    ["draw_tree",{"id":"arbre","nodes":[{"id":"r","label":"tryLock()","children":["f","v"]},{"id":"f","label":"Faux : autre tâche","children":[]},{"id":"v","label":"Vrai : on entre","children":[]}]}],
    ["write_step",{"id":"s2","number":2,"text":"Si vrai : try-finally avec unlock() obligatoire","color":"green"}],
    ["write_step",{"id":"s3","number":3,"text":"Si faux : pas de unlock (on ne possède pas le verrou)","color":"red"}],
    ["write_code",{"id":"code","language":"java","code":"if (lock.tryLock()) {\n  try {\n    travail();\n  } finally {\n    lock.unlock();\n  }\n} else {\n  autreChose();\n}"}],
    ["write_text",{"id":"note","text":"Jamais de unlock() sans tryLock() réussi","style":"note"}],
  ],
  // Mots-clés à côté des lignes du code ; sur écran large, le code est à droite et ses notes passent dessous.
  "notes-code": [
    ["write_text",{"id":"titre","text":"Sémaphore : un compteur de permis","style":"title"}],
    ["write_code",{"id":"code","language":"java","code":"Semaphore places = new Semaphore(2);\n\nvoid seGarer() throws InterruptedException {\n    places.acquire();\n    try {\n        stationner();\n    } finally {\n        places.release();\n    }\n}"}],
    ["highlight",{"target_id":"code","line":1,"note":"2 permis au départ"}],
    ["highlight",{"target_id":"code","line":4,"note":"prend 1 permis, ou attend"}],
    ["highlight",{"target_id":"code","line":8,"note":"rend 1 permis","color":"green"}],
    ["write_step",{"id":"s1","number":1,"text":"Départ : 2 permis"}],
  ],
  "large-notes-code": [
    ["write_text",{"id":"def","text":"Sémaphore = compteur de permis","style":"keyword"}],
    ["write_code",{"id":"code","language":"java","code":"Semaphore places = new Semaphore(2);\n\nvoid seGarer() throws InterruptedException {\n    places.acquire();\n    try {\n        stationner();\n    } finally {\n        places.release();\n    }\n}"}],
    ["highlight",{"target_id":"code","line":4,"note":"prend 1 permis"}],
  ],
  personnages: [
    ["draw_diagram",{"id":"verrou","direction":"LR","nodes":[{"id":"t1","label":"Thread 1","shape":"man","color":"blue"},{"id":"v","label":"Verrou","color":"orange"},{"id":"t2","label":"Thread 2","shape":"woman","color":"purple"}],"edges":[{"from":"t1","to":"v","label":"lock()"},{"from":"t2","to":"v","label":"attend","dashed":true}]}],
    ["draw_diagram",{"id":"web","direction":"TD","nodes":[{"id":"u","label":"Utilisateur","shape":"person"},{"id":"n","label":"Navigateur","color":"blue"},{"id":"s","label":"Serveur","color":"purple"}],"edges":[{"from":"u","to":"n","label":"clique"},{"from":"n","to":"s","label":"GET /"}]}],
  ],
  code: [
    ["write_code", {"id":"code-java","code":"// Les threads qui ont besoin de la config\nsynchronized (verrou) {\n    while (!configPrete) {\n        verrou.wait();\n    }\n}\n\n// Le thread qui a chargé la config\nsynchronized (verrou) {\n    configPrete = true;\n    verrou.notifyAll();\n}","language":"java"}],
    ["write_code", {"id":"code-python","code":"def carre(x):  # une fonction simple\n    \"\"\"Renvoie x au carré.\"\"\"\n    return x ** 2\n\nprint(carre(12), None, True)","language":"python"}],
    ["write_code", {"id":"code-sql","code":"SELECT nom, COUNT(*) AS total\nFROM eleves e JOIN notes n ON n.eleve = e.id\nWHERE n.valeur >= 10 -- admis\nGROUP BY nom ORDER BY total DESC;","language":"sql"}],
    ["write_code", {"id":"code-long","code":"String message = String.format(\"Bonjour %s, tu as %d nouveaux messages et %d notifications\", prenom, nbMessages, nbNotifications);","language":"java"}],
  ],
  maquettes: [
    ["draw_mockup",{"id":"connexion","title":"Connexion","widgets":[{"kind":"text","label":"Bienvenue !"},{"kind":"input","label":"Email"},{"kind":"input","label":"Mot de passe"},{"kind":"checkbox","label":"Rester connecté","on":true},{"kind":"button","label":"Se connecter"}]}],
    ["draw_mockup",{"id":"tout","title":"Réglages du profil","widgets":[{"kind":"search","label":"Rechercher un ami"},{"kind":"dropdown","label":"Choisis ton pays de naissance"},{"kind":"radio","label":"Élève","on":true},{"kind":"radio","label":"Prof"},{"kind":"toggle","label":"Notifications","on":true},{"kind":"slider","label":"Volume"},{"kind":"textarea","label":"Présente-toi"},{"kind":"image","label":"Photo de profil"},{"kind":"video","label":"Vidéo de présentation"}]}],
  ],
  maths: [
    ["write_step",{"id":"m0","number":4,"text":"2.4 : $\\text{R} = \\text{D} / \\text{Q}$ avec $Q = \\log_2(V)$"}],
    ["write_step",{"id":"m1","number":1,"text":"Dé 2 = 3 : $(1,3),(2,3),(3,3),(4,3),(5,3),(6,3)$"}],
    ["write_step",{"id":"m2","number":2,"text":"$|B| = 6 + 6 - 1 = 11$ issues"}],
    ["write_step",{"id":"m3","number":3,"text":"$A \\cap B = \\{(3,4), (4,3)\\}$, soit $2$ issues"}],
    ["write_step",{"id":"m4","number":4,"text":"$P(A \\mid B) = \\frac{2}{11} \\approx 18{,}2\\%$"}],
    ["write_step",{"id":"m5","number":5,"text":"$x = \\frac{-b + \\sqrt{\\Delta}}{2a}$"}],
  ],
  chaine: [
    ["draw_diagram",{"id":"long","nodes":[{"id":"e0","label":"Code source"},{"id":"e1","label":"Analyse lexicale"},{"id":"e2","label":"Analyse syntaxique"},{"id":"e3","label":"Typage"},{"id":"e4","label":"Génération de code"},{"id":"e5","label":"Exécutable","color":"green"}],"edges":[{"from":"e0","to":"e1"},{"from":"e1","to":"e2","label":"tokens"},{"from":"e2","to":"e3","label":"AST"},{"from":"e3","to":"e4","label":"AST typé"},{"from":"e4","to":"e5"}]}],
  ],
  web: [
    ["draw_sequence",{"id":"web","actors":[{"id":"n","label":"Navigateur"},{"id":"d","label":"DNS"},{"id":"w","label":"Serveur web"},{"id":"b","label":"Base de données"}],"messages":[{"from":"n","to":"d","label":"adresse de site.fr ?"},{"from":"d","to":"n","label":"93.184.216.34","dashed":true},{"from":"n","to":"w","label":"GET /profil"},{"from":"w","to":"w","label":"vérifie la session"},{"from":"w","to":"b","label":"SELECT utilisateur"},{"from":"b","to":"b","label":"met en cache"},{"from":"b","to":"w","label":"1 ligne","dashed":true},{"from":"w","to":"n","label":"200 OK + HTML","dashed":true}]}],
  ],
  graphes: [
    ["draw_diagram",{"id":"graphe","nodes":[{"id":"A","label":"A","shape":"circle","color":"green"},{"id":"B","label":"B","shape":"circle"},{"id":"C","label":"C","shape":"circle","color":"green"},{"id":"D","label":"D","shape":"circle"},{"id":"E","label":"E","shape":"circle"},{"id":"F","label":"F","shape":"circle","color":"green"}],"edges":[{"from":"A","to":"B","label":"7","arrow":"none"},{"from":"B","to":"D","label":"2","arrow":"none"},{"from":"C","to":"D","label":"8","arrow":"none"},{"from":"D","to":"E","label":"5","arrow":"none"},{"from":"F","to":"E","label":"1","arrow":"none"},{"from":"A","to":"C","label":"3","arrow":"none","color":"green"},{"from":"C","to":"F","label":"4","arrow":"none","color":"green"}]}],
    ["draw_diagram",{"id":"archi","nodes":[{"id":"u","label":"Utilisateur","color":"orange"},{"id":"f","label":"React","group":"Navigateur"},{"id":"e","label":"État","group":"Navigateur"},{"id":"a","label":"API","group":"Serveur","color":"purple"},{"id":"q","label":"File","group":"Serveur","color":"purple"},{"id":"db","label":"PostgreSQL","group":"Serveur","color":"green"}],"edges":[{"from":"u","to":"f","label":"clic"},{"from":"f","to":"a","label":"requête"},{"from":"a","to":"db","label":"SQL"},{"from":"a","to":"q"},{"from":"f","to":"e","arrow":"both"},{"from":"a","to":"f","label":"JSON","dashed":true}]}],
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
    const page = await browser.newPage({ viewport: { width: name.startsWith("large-") ? 1950 : 1500, height: 950 } });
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
    // Dans un schéma : aucun texte sur un autre texte, ni sur une forme voisine.
    const clash = await page.evaluate(() => {
      const els = window.__engine.snapshot().elements.filter((e) => !e.isDeleted);
      const hit = (a, b) => a.x + 1 < b.x + b.width && b.x + 1 < a.x + a.width && a.y + 1 < b.y + b.height && b.y + 1 < a.y + a.height;
      const solid = (e) => ["rectangle", "ellipse", "diamond"].includes(e.type) && (e.boundElements ?? []).some((b) => b.type === "text");
      return els.filter((t) => t.type === "text").flatMap((t) => els
        .filter((o) => o !== t && o.customData?.boardId === t.customData?.boardId && o.id !== t.containerId && (o.type === "text" ? o.id > t.id : solid(o)) && hit(t, o))
        .map((o) => `${t.text} / ${o.text ?? o.type}`));
    });
    // Aucun texte sur la ligne de vie d'un acteur (sauf sur un fond blanc), et chaque message entre ses deux colonnes.
    clash.push(...await page.evaluate(() => {
      const els = window.__engine.snapshot().elements.filter((e) => !e.isDeleted);
      const same = (a, b) => a.customData?.boardId === b.customData?.boardId;
      const on = (t, l) => l.x > t.x - 2 && l.x < t.x + t.width + 2 && t.y < l.y + l.height && l.y < t.y + t.height;
      const white = (t) => els.some((r) => r.type === "rectangle" && r.backgroundColor === "#ffffff" && same(r, t) && r.x <= t.x && r.y <= t.y + 1 && r.x + r.width >= t.x + t.width);
      return els.filter((t) => t.type === "text" && !t.containerId && !white(t)).flatMap((t) => els.filter((l) => l.type === "line" && l.strokeStyle === "dashed" && same(l, t) && on(t, l)).map(() => `${t.text} / ligne de vie`));
    }));
    for (const t of clash) fail(`${name} : chevauchement : ${t}`);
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
