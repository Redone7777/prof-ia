import { expect, test } from "vitest";
import { BoardEngine } from "../../src/board/BoardEngine.ts";

function fakeApi() {
  let elements: any[] = [];
  const api = {
    updates: 0,
    getSceneElements: () => elements.filter((e) => !e.isDeleted),
    updateScene: (d: any) => { api.updates++; if (d.elements) elements = d.elements; },
    addFiles: () => {},
    scrollToContent: () => {},
  };
  return api;
}
let n = 0;
const convert = (sk: any[]) => sk.map((s) => ({ ...s, id: `e${n++}`, version: 1, width: s.width ?? 100, height: s.height ?? 30, opacity: 100 }));
const deps = (api: any) => ({ api, convert, measure: (s: string, size: number) => s.length * size * 0.5, animate: false });

test("highlight vers un id inconnu → erreur, aucun élément ajouté", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  const r = await engine.apply({ type: "highlight", targetId: "nope", kind: "circle" });
  expect(r.ok).toBe(false);
  expect(api.updates).toBe(0);
});
test("TeX invalide → erreur, aucun élément ajouté", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  const r = await engine.apply({ type: "write_formula", id: "f", latex: "\\frac{" });
  expect(r.ok).toBe(false);
  expect(api.updates).toBe(0);
});
test("une étape est dessinée et enregistrée", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  expect((await engine.apply({ type: "write_step", id: "step-1", number: 1, text: "a = 2" })).ok).toBe(true);
  expect(engine.items().map((i) => i.id)).toEqual(["step-1"]);
  expect(api.getSceneElements().every((e: any) => e.customData?.boardId === "step-1")).toBe(true);
});
test("réécrire un id remplace ses éléments", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_step", id: "step-1", number: 1, text: "a" });
  const before = api.getSceneElements().length;
  await engine.apply({ type: "write_step", id: "step-1", number: 1, text: "b" });
  expect(api.getSceneElements().length).toBe(before);
  expect(engine.items()).toHaveLength(1);
});
test("highlight avec note ajoute la note comme bloc", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_step", id: "step-2", number: 2, text: "Δ = 16" });
  expect((await engine.apply({ type: "highlight", targetId: "step-2", kind: "circle", note: "64 − 48" })).ok).toBe(true);
  expect(engine.items().map((i) => i.id)).toEqual(["step-2", "step-2-note"]);
  expect(engine.items()[0].summary).toContain("entouré");
});
test("new_section : rien ne s'efface, les anciens éléments sont renommés p1:", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_step", id: "step-1", number: 1, text: "a" });
  const before = api.getSceneElements().length;
  expect((await engine.apply({ type: "new_section" })).ok).toBe(true);
  expect(api.getSceneElements().length).toBe(before);
  expect(engine.items().map((i) => i.id)).toEqual(["p1:step-1"]);
  expect(api.getSceneElements().every((e: any) => e.customData.boardId === "p1:step-1")).toBe(true);
});
test("new_section : le nouvel exercice continue plus bas, sans écraser l'ancien", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_step", id: "step-1", number: 1, text: "a" });
  await engine.apply({ type: "new_section" });
  await engine.apply({ type: "write_step", id: "step-1", number: 1, text: "b" });
  const [old, cur] = engine.items();
  expect(old.id).toBe("p1:step-1");
  expect(cur.id).toBe("step-1");
  expect(cur.box.x).toBe(old.box.x);
  expect(cur.box.y).toBeGreaterThan(old.box.y + old.box.height);
});
test("new_section : deux exercices terminés → p1: puis p2:, et un ancien élément reste désignable", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_step", id: "s", number: 1, text: "a" });
  await engine.apply({ type: "new_section" });
  await engine.apply({ type: "write_step", id: "s", number: 1, text: "b" });
  await engine.apply({ type: "new_section" });
  expect(engine.items().map((i) => i.id)).toEqual(["p1:s", "p2:s"]);
  expect((await engine.apply({ type: "highlight", targetId: "p1:s", kind: "circle", note: "revoir" })).ok).toBe(true);
  expect(engine.items().map((i) => i.id)).toContain("p1:s-note");
});
test("new_section sur un tableau vide ne fait rien", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "new_section" });
  await engine.apply({ type: "write_step", id: "s", number: 1, text: "a" });
  expect(engine.items().map((i) => i.id)).toEqual(["s"]);
});
test("les commandes s'exécutent dans l'ordre d'appel", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  const a = engine.apply({ type: "write_formula", id: "f1", latex: "x" });
  const b = engine.apply({ type: "write_step", id: "s1", number: 1, text: "y" });
  await Promise.all([a, b]);
  expect(engine.items().map((i) => i.id)).toEqual(["f1", "s1"]);
});

test("la note d'un highlight se place juste sous sa cible et décale la suite", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_step", id: "step-2", number: 2, text: "Δ = 16" });
  await engine.apply({ type: "write_step", id: "step-3", number: 3, text: "x = 1" });
  const step3Before = engine.items().find((i) => i.id === "step-3")!.box.y;
  await engine.apply({ type: "highlight", targetId: "step-2", kind: "circle", note: "64 − 48" });
  const byId = Object.fromEntries(engine.items().map((i) => [i.id, i.box]));
  expect(byId["step-2-note"].y).toBeGreaterThan(byId["step-2"].y);
  expect(byId["step-2-note"].y).toBeLessThan(byId["step-3"].y);
  expect(byId["step-3"].y).toBeGreaterThan(step3Before);
  const step3Els = api.getSceneElements().filter((e: any) => e.customData?.boardId === "step-3");
  expect(Math.min(...step3Els.map((e: any) => e.y))).toBeCloseTo(byId["step-3"].y, 0);
});

test("cancelPending abandonne les commandes en attente dans le moteur (interruption)", async () => {
  const api = fakeApi();
  const engine = new BoardEngine({ ...deps(api), animate: true } as any);
  const a = engine.apply({ type: "write_step", id: "step-1", number: 1, text: "un texte assez long pour animer" });
  const b = engine.apply({ type: "write_step", id: "step-2", number: 2, text: "suite" });
  expect(engine.pending).toBe(2);
  await new Promise((r) => setTimeout(r, 50));
  engine.cancelPending();
  expect((await a).ok).toBe(true);
  expect((await b).ok).toBe(false);
  expect(engine.items().map((i) => i.id)).toEqual(["step-1"]);
  expect(engine.pending).toBe(0);
});

test("après cancelPending, les nouvelles commandes s'exécutent normalement", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  engine.cancelPending();
  expect((await engine.apply({ type: "write_step", id: "s", number: 1, text: "a" })).ok).toBe(true);
});
import { animationFor } from "../../src/board/BoardEngine.ts";
test("rythme d'écriture : une formule s'écrit, à une vitesse de main", () => {
  const a = animationFor({ type: "write_formula", id: "f", latex: "x" }, [{ id: "a", version: 1, type: "image", width: 300, height: 40 }]);
  expect(a.mode).toBe("write");
  expect(a.ms).toBeGreaterThanOrEqual(1800);
});
test("rythme d'écriture : un texte de 30 lettres prend environ 2 s", () => {
  const a = animationFor({ type: "write_text", id: "t", text: "x", style: "title" }, [{ id: "a", version: 1, type: "text", text: "a".repeat(30) }]);
  expect(a.mode).toBe("write");
  expect(a.ms).toBeGreaterThanOrEqual(1800);
  expect(a.ms).toBeLessThanOrEqual(2600);
});
function fakeApiWithFiles() {
  const api: any = fakeApi();
  const files: Record<string, any> = {};
  api.addFiles = (fs: any[]) => fs.forEach((f) => (files[f.id] = f));
  api.getFiles = () => files;
  return api;
}
test("snapshot / restore : une séance rouverte retrouve son tableau et peut continuer", async () => {
  const api = fakeApiWithFiles();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_step", id: "s1", number: 1, text: "a" });
  await engine.apply({ type: "write_formula", id: "f", latex: "x^2" });
  await engine.apply({ type: "new_section" });
  const snap = JSON.parse(JSON.stringify(engine.snapshot()));

  const api2 = fakeApiWithFiles();
  const engine2 = new BoardEngine(deps(api2) as any);
  engine2.restore(snap);
  expect(engine2.items()).toEqual(engine.items());
  expect(api2.getSceneElements().length).toBe(api.getSceneElements().length);
  expect(Object.keys(api2.getFiles())).toEqual(Object.keys(api.getFiles()));
  expect((await engine2.apply({ type: "highlight", targetId: "p1:s1", kind: "circle" })).ok).toBe(true);
  await engine2.apply({ type: "write_step", id: "s1", number: 1, text: "b" });
  expect(engine2.items().map((i) => i.id)).toEqual(["p1:s1", "p1:f", "s1"]);
});
test("reset : nouvelle séance, tableau vierge", async () => {
  const api = fakeApiWithFiles();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_step", id: "s1", number: 1, text: "a" });
  engine.reset();
  expect(engine.items()).toEqual([]);
  expect(api.getSceneElements()).toEqual([]);
  await engine.apply({ type: "write_step", id: "s1", number: 1, text: "b" });
  expect(engine.items()[0].box.x).toBe(40);
});
test("surligner : le fluo est placé derrière l'élément ciblé (comme un vrai surligneur)", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_step", id: "s1", number: 1, text: "a = 2" });
  await engine.apply({ type: "write_step", id: "s2", number: 2, text: "b = 3" });
  expect((await engine.apply({ type: "highlight", targetId: "s1", kind: "marker", color: "green" })).ok).toBe(true);
  const ids = api.getSceneElements().map((e: any) => e.customData?.boardId);
  expect(ids.indexOf("s1-hl")).toBeLessThan(ids.indexOf("s1"));
  expect(ids.lastIndexOf("s1-hl")).toBeLessThan(ids.indexOf("s1"));
  expect(engine.items().find((i) => i.id === "s1")!.summary).toMatch(/ · surligné$/);
});
test("le cadre d'un arbre suit ses vrais bords : ses traits ne l'élargissent pas", async () => {
  const api = fakeApi();
  // Comme Excalidraw : un trait sans largeur déclarée reçoit 100 px par défaut, quels que soient ses points.
  const real = (sk: any[]) => sk.map((s) => ({
    ...s, id: `r${n++}`, version: 1, opacity: 100,
    width: s.width || (s.points ? 100 : s.text.length * s.fontSize * 0.5),
    height: s.height || (s.points ? 0 : s.fontSize * 1.25),
  }));
  const engine = new BoardEngine({ ...deps(api), convert: real } as any);
  await engine.apply({ type: "draw_tree", id: "t", nodes: [{ id: "a", label: "a", children: ["long", "b"] }, { id: "long", label: "x".repeat(20), children: [] }, { id: "b", label: "b", children: [] }] });
  const texts = api.getSceneElements().filter((e: any) => e.type === "text");
  const left = Math.min(...texts.map((e: any) => e.x)), right = Math.max(...texts.map((e: any) => e.x + e.width));
  const box = engine.items()[0].box;
  expect(box.x).toBeCloseTo(left, 3);
  expect(box.x + box.width).toBeCloseTo(right, 3);
});
test("la vue descend avec le prof sans bouger de gauche à droite", async () => {
  const api: any = fakeApi();
  const seen: { x: number; width: number; y: number }[] = [];
  api.scrollToContent = ([t]: any[]) => seen.push({ x: t.x, width: t.width, y: t.y });
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_text", id: "t", text: "Court", style: "title" });
  await engine.apply({ type: "write_step", id: "s", number: 1, text: "une étape nettement plus large que le titre" });
  expect(seen.map((v) => [v.x, v.width])).toEqual([[40, 760], [40, 760]]);
  expect(seen[1].y).toBeGreaterThan(seen[0].y);
});
test("une ancienne séance en colonnes est rouverte en une seule bande, et la suite s'écrit en bas", async () => {
  const api: any = fakeApiWithFiles();
  const seen: any[] = [];
  api.scrollToContent = ([t]: any[]) => seen.push(t);
  const el = (id: string, owner: string, x: number, y: number) => ({ id, version: 1, type: "rectangle", x, y, width: 100, height: 50, customData: { boardId: owner } });
  const engine = new BoardEngine(deps(api) as any);
  engine.restore({ elements: [el("1", "a", 40, 40), el("2", "b", 680, 40)], files: {}, items: [], part: 0, layout: { columns: [], boxes: {} } } as any);
  await engine.apply({ type: "write_step", id: "c", number: 1, text: "suite" });
  const ys = engine.items().map((i) => [i.id, i.box.x, i.box.y]);
  expect(ys).toEqual([["a", 40, 40], ["b", 40, 118], ["c", 40, 196]]);
  expect(seen[0].y).toBe(118); // rouverte là où le prof s'était arrêté
});
test("le tableau prend la largeur visible : schémas plus larges, textes toujours lisibles", async () => {
  const wideApi = fakeApi() as any;
  wideApi.getAppState = () => ({ width: 1500, height: 800, zoom: { value: 1 } });
  const e = new BoardEngine(deps(wideApi));
  const nodes = Array.from({ length: 8 }, (_, i) => ({ id: `n${i}`, label: `Étape ${i}`, shape: "box" as const }));
  const edges = nodes.slice(1).map((nd, i) => ({ from: nodes[i].id, to: nd.id }));
  await e.apply({ type: "draw_diagram", id: "g", direction: "LR", nodes, edges });
  await e.apply({ type: "write_text", id: "t", text: "mot ".repeat(120), style: "note" });
  const box = (id: string) => e.items().find((i) => i.id === id)!.box;
  expect(box("g").width).toBeGreaterThan(900);
  expect(box("g").width).toBeLessThanOrEqual(1500);
  expect(box("t").width).toBeLessThanOrEqual(760);
  const narrow = new BoardEngine(deps(fakeApi()));
  await narrow.apply({ type: "draw_diagram", id: "g", direction: "LR", nodes, edges });
  expect(narrow.items()[0].box.width).toBeLessThanOrEqual(760);
});

test("ce que l'élève a dessiné lui-même : résumé pour le prof, et le prof écrit en dessous", async () => {
  const api = fakeApi();
  const e = new BoardEngine(deps(api));
  await e.apply({ type: "write_text", id: "title", text: "Exercice", style: "title" });
  expect(e.studentNotes()).toEqual([]);
  const mine = [
    { id: "u1", type: "text", text: "x = 3 ?", x: 60, y: 200, width: 80, height: 25, version: 1 },
    { id: "u2", type: "rectangle", x: 40, y: 190, width: 200, height: 120, version: 1 },
    { id: "u3", type: "freedraw", x: 300, y: 220, width: 50, height: 40, version: 1 },
  ];
  api.updateScene({ elements: [...api.getSceneElements(), ...mine] });
  expect(e.studentNotes()).toEqual(["texte : x = 3 ?", "dessins : 1 rectangle, 1 trait à main levée"]);
  await e.apply({ type: "write_step", id: "s1", number: 1, text: "Vérifions" });
  expect(e.items().find((i) => i.id === "s1")!.box.y).toBeGreaterThanOrEqual(310);
  const before = e.studentVersion();
  expect(before).not.toBe("");
  api.updateScene({ elements: api.getSceneElements().map((el: any) => (el.id === "u1" ? { ...el, text: "x = 4", version: 2 } : el)) });
  expect(e.studentVersion()).not.toBe(before);
});
test("écran large : un arbre étroit se met à droite de l'étape qui l'annonce, les étapes suivantes à gauche", async () => {
  const wideApi = fakeApi() as any;
  wideApi.getAppState = () => ({ width: 1500, height: 800, zoom: { value: 1 } });
  const e = new BoardEngine(deps(wideApi));
  await e.apply({ type: "write_text", id: "titre", text: "tryLock", style: "title" });
  await e.apply({ type: "write_step", id: "s1", number: 1, text: "tryLock() renvoie vrai ou faux" });
  await e.apply({ type: "draw_tree", id: "arbre", nodes: [{ id: "r", label: "tryLock()", children: ["a", "b"] }, { id: "a", label: "Faux", children: [] }, { id: "b", label: "Vrai", children: [] }] });
  await e.apply({ type: "write_step", id: "s2", number: 2, text: "Si vrai : on entre" });
  const box = (id: string) => e.items().find((i) => i.id === id)!.box;
  expect(box("arbre").x).toBeGreaterThanOrEqual(box("s1").x + 760);
  expect(box("arbre").y).toBe(box("s1").y);
  expect(box("s2")).toMatchObject({ x: box("s1").x });
  expect(box("s2").y).toBeLessThan(box("arbre").y + box("arbre").height); // à côté de l'arbre, pas dessous
  expect(box("titre").y + box("titre").height).toBeLessThan(box("s1").y);
});
test("maquette d'écran : dessinée, résumée pour le prof, placée comme un schéma", async () => {
  const e = new BoardEngine(deps(fakeApi()));
  const r = await e.apply({ type: "draw_mockup", id: "login", title: "Connexion", widgets: [{ kind: "input", label: "Email" }, { kind: "button", label: "Entrer" }] });
  expect(r).toEqual({ ok: true });
  expect(e.items()[0]).toMatchObject({ id: "login", kind: "draw_mockup", summary: "maquette : Connexion (2 éléments)" });
});

const CODE = "Semaphore places = new Semaphore(2);\nplaces.acquire();\nplaces.release();";
const ofId = (api: any, id: string) => api.getSceneElements().filter((e: any) => e.customData?.boardId === id);

test("la note d'une ligne de code s'écrit à droite du code, à la hauteur de cette ligne", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_code", id: "code", code: CODE, language: "java" });
  const code = engine.items()[0];
  expect((await engine.apply({ type: "highlight", targetId: "code", kind: "marker", line: 2, note: "prend 1 permis" })).ok).toBe(true);
  const note = ofId(api, "code-hl2").find((e: any) => e.type === "text");
  expect(note.text).toBe("prend 1 permis");
  expect(note.x).toBeGreaterThan(code.box.x + code.box.width);
  const line = code.lines![1];
  expect(note.y).toBeGreaterThanOrEqual(code.box.y + line.y - 20);
  expect(note.y).toBeLessThanOrEqual(code.box.y + line.y + line.height);
  // La note ne prend pas de place dans la bande : rien n'est ajouté sous le code.
  expect(engine.items().map((i) => i.id)).toEqual(["code"]);
});
test("plusieurs lignes du même code gardent chacune leur note", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_code", id: "code", code: CODE, language: "java" });
  await engine.apply({ type: "highlight", targetId: "code", kind: "marker", line: 2, note: "prend" });
  await engine.apply({ type: "highlight", targetId: "code", kind: "marker", line: 3, note: "rend" });
  expect(ofId(api, "code-hl2").length).toBeGreaterThan(0);
  expect(ofId(api, "code-hl3").length).toBeGreaterThan(0);
});
test("une ligne de code qui n'existe pas est refusée", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_code", id: "code", code: CODE, language: "java" });
  const r = await engine.apply({ type: "highlight", targetId: "code", kind: "marker", line: 9 });
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.error).toMatch(/3 lignes/);
});
test("viser une ligne d'un élément qui n'est pas du code est refusé", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_step", id: "s", number: 1, text: "a" });
  expect((await engine.apply({ type: "highlight", targetId: "s", kind: "marker", line: 1 })).ok).toBe(false);
});
test("réécrire le code efface les notes de ses lignes", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_code", id: "code", code: CODE, language: "java" });
  await engine.apply({ type: "highlight", targetId: "code", kind: "marker", line: 2, note: "prend" });
  await engine.apply({ type: "write_code", id: "code", code: "x = 1", language: "python" });
  expect(ofId(api, "code-hl2")).toHaveLength(0);
});
test("les notes de lignes suivent leur code dans une nouvelle partie", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_code", id: "code", code: CODE, language: "java" });
  await engine.apply({ type: "highlight", targetId: "code", kind: "marker", line: 2, note: "prend" });
  await engine.apply({ type: "new_section" });
  expect(ofId(api, "p1:code-hl2").length).toBeGreaterThan(0);
});
test("le fluo d'une ligne de code passe devant le fond gris du code et derrière son texte", async () => {
  const api = fakeApi();
  const engine = new BoardEngine(deps(api) as any);
  await engine.apply({ type: "write_code", id: "code", code: CODE, language: "java" });
  await engine.apply({ type: "highlight", targetId: "code", kind: "marker", line: 2 });
  await engine.apply({ type: "highlight", targetId: "code", kind: "marker", line: 3 });
  const scene = api.getSceneElements();
  const at = (pred: (e: any) => boolean) => scene.findIndex(pred);
  const background = at((e: any) => e.customData?.boardId === "code" && e.type === "rectangle");
  const firstText = at((e: any) => e.customData?.boardId === "code" && e.type === "text");
  for (const id of ["code-hl2", "code-hl3"]) {
    const marker = at((e: any) => e.customData?.boardId === id && e.type === "rectangle");
    expect(marker).toBeGreaterThan(background);
    expect(marker).toBeLessThan(firstText);
  }
});

test("réécrire un schéma avec un nœud de plus : seuls les nouveaux éléments s'animent, les anciens gardent leur tracé", async () => {
  const frames: any[][] = [];
  const api = fakeApi();
  const update = api.updateScene;
  api.updateScene = (d: any) => { if (d.elements) frames.push(d.elements); update(d); };
  let seed = 0;
  const seeded = (sk: any[], o?: any) => convert(sk).map((e: any) => ({ ...e, seed: ++seed }));
  const engine = new BoardEngine({ ...deps(api), convert: seeded, animate: true } as any);
  const node = (id: string) => ({ id, label: id.toUpperCase(), shape: "box" as const });
  await engine.apply({ type: "draw_diagram", id: "d", direction: "LR", nodes: [node("a"), node("b")], edges: [{ from: "a", to: "b" }] });
  // Les noms des nœuds sont portés par leurs rectangles (Excalidraw en fait des textes liés).
  const before = new Map(api.getSceneElements().filter((e: any) => e.label).map((e: any) => [e.label.text, e.seed]));
  frames.length = 0;
  await engine.apply({ type: "draw_diagram", id: "d", direction: "LR", nodes: [node("a"), node("b"), node("c")], edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }] });
  const first = frames[0].filter((e: any) => e.customData?.boardId === "d");
  const text = (t: string) => first.find((e: any) => e.label?.text === t);
  expect(text("A").opacity).toBe(100);
  expect(text("B").opacity).toBe(100);
  expect(text("C").opacity).toBe(0);
  expect(api.getSceneElements().find((e: any) => e.label?.text === "A").seed).toBe(before.get("A"));
});
