import { boundsOf, libraryItem, scaled } from "./library.ts";
import { FONT, INK } from "./palette.ts";
import type { BoardCommand, MockupKind, MockupWidget } from "./types.ts";

type Mockup = Extract<BoardCommand, { type: "draw_mockup" }>;
type Skeleton = Record<string, any> & { type: string };

/** Les éléments d'interface de la bibliothèque sont minuscules (texte de 8 à 11 px) : on les agrandit nettement. */
const K = 2.4;
const PAD = 24;
const GAP = 18;
const TITLE_SIZE = 22;
const TEXT_SIZE = 18;
/** Le gris clair des textes d'exemple de la bibliothèque se lit mal au tableau. */
const PLACEHOLDER = "#868e96";
const MIN_WIDTH = 320;

/**
 * Élément de la bibliothèque pour chaque sorte, son échelle, et où va le texte du prof :
 * replace = à la place du texte d'exemple, right = à droite, below = dessous (légende).
 */
const SPEC: Record<Exclude<MockupKind, "text">, { item: (on: boolean) => string; k?: number; text: "replace" | "right" | "below"; label: string }> = {
  input: { item: () => "Text field with placeholder", text: "replace", label: "Saisis ici" },
  textarea: { item: () => "Text area with placeholder", text: "replace", label: "Ton message" },
  button: { item: () => "Filled button (text only)", text: "replace", label: "Valider" },
  checkbox: { item: (on) => (on ? "Selected checkbox (text+icon)" : "Checkbox (text+icon)"), text: "replace", label: "Option" },
  radio: { item: (on) => (on ? "Selected radio button (text+icon)" : "Radio button (text+icon)"), text: "replace", label: "Choix" },
  toggle: { item: (on) => (on ? "Rounded toggle (ON)" : "Rounded toggle (OFF)"), text: "right", label: "Activé" },
  dropdown: { item: () => "Dropdown menu", text: "replace", label: "Choisir…" },
  search: { item: () => "Search field", text: "replace", label: "Rechercher" },
  slider: { item: () => "Filled slider", text: "right", label: "Volume" },
  image: { item: () => "Image placeholder", k: 1.2, text: "below", label: "" },
  video: { item: () => "Videoplayer", k: 0.8, text: "below", label: "" },
};

type Measure = (s: string, fontSize: number) => number;

const textWidth = (e: Skeleton, measure: Measure) => (e.width !== undefined ? e.width : measure(String(e.text), e.fontSize));
const rightOf = (e: Skeleton, measure: Measure) =>
  e.points ? Math.max(...e.points.map((p: number[]) => e.x + p[0])) : e.x + (e.type === "text" ? textWidth(e, measure) : e.width);
const bottomOf = (e: Skeleton) => (e.points ? Math.max(...e.points.map((p: number[]) => e.y + p[1])) : e.y + (e.type === "text" ? e.fontSize * 1.25 : e.height));

/** Texte écrit à la main par le prof. */
const handText = (text: string, x: number, y: number, fontSize: number, strokeColor = INK): Skeleton =>
  ({ type: "text", text, x, y, fontSize, fontFamily: FONT.Excalifont, strokeColor });

/**
 * Met le texte du prof à la place du texte d'exemple. Le cadre qui l'entoure s'élargit s'il le faut, et ce qui est
 * à droite du texte dans ce cadre (flèche d'un menu, ascenseur) reste collé au bord droit.
 */
function relabel(els: Skeleton[], label: string, measure: Measure): Skeleton[] {
  const out = els.map((e) => ({ ...e }));
  const i = out.findIndex((e) => e.type === "text");
  if (i < 0) return out;
  const t = out[i];
  const oldW: number = t.width;
  const newW = measure(label, t.fontSize);
  const box = out
    .filter((e) => e.type === "rectangle" && e.x <= t.x && e.y <= t.y && e.x + e.width >= t.x + oldW && e.y + e.height >= t.y + t.height)
    .sort((a, b) => a.width * a.height - b.width * b.height)[0];
  const gray = t.strokeColor !== "#000000" && t.strokeColor !== "white" && t.strokeColor !== "#ffffff";
  out[i] = { ...handText(label, t.x, t.y, t.fontSize, gray ? PLACEHOLDER : t.strokeColor) };
  if (!box) return out;
  if (t.textAlign === "center") {
    const pad = Math.max((box.width - oldW) / 2, 12);
    box.width = Math.max(box.width, newW + 2 * pad);
    out[i].x = box.x + (box.width - newW) / 2;
    return out;
  }
  const pad = t.x - box.x;
  const after = out.filter((e) => e !== box && e !== out[i] && e.x >= t.x + oldW && e.x < box.x + box.width);
  const limit = after.length ? Math.min(...after.map((e) => e.x)) : box.x + box.width;
  const delta = Math.max(0, t.x + newW + pad - limit);
  box.width += delta;
  for (const e of after) e.x += delta;
  return out;
}

/** Un élément de la maquette, son coin haut gauche en (0, 0). */
function widget(w: MockupWidget, measure: Measure): Skeleton[] {
  if (w.kind === "text") return [handText(w.label ?? "Texte", 0, 0, TEXT_SIZE)];
  const spec = SPEC[w.kind];
  const label = w.label ?? spec.label;
  const els = scaled(libraryItem(spec.item(w.on === true)), spec.k ?? K, 0, 0, INK);
  if (spec.text === "replace") return relabel(els, label, measure);
  if (!label) return els;
  const b = boundsOf(els as never);
  if (spec.text === "right") return [...els, handText(label, b.width + 12, b.height / 2 - (TEXT_SIZE * 1.25) / 2, TEXT_SIZE)];
  return [...els, handText(label, 0, b.height + 6, TEXT_SIZE)];
}

/** Maquette d'écran : une fenêtre (titre facultatif) et ses éléments d'interface, l'un sous l'autre. */
export function drawMockup(cmd: Mockup, ctx: { measure: Measure }): Skeleton[] {
  const head: Skeleton[] = [];
  let y = PAD;
  if (cmd.title) {
    head.push(handText(cmd.title, PAD, PAD - 6, TITLE_SIZE));
    y = PAD - 6 + TITLE_SIZE * 1.25 + 10; // trait de la barre de titre
  }
  const titleLine = y;
  if (cmd.title) y += GAP;
  const body: Skeleton[] = [];
  let widest = cmd.title ? ctx.measure(cmd.title, TITLE_SIZE) : 0;
  for (const w of cmd.widgets) {
    const els = widget(w, ctx.measure);
    const left = Math.min(...els.map((e) => e.x));
    const top = Math.min(...els.map((e) => (e.points ? Math.min(...e.points.map((p: number[]) => e.y + p[1])) : e.y)));
    const moved = els.map((e) => ({ ...e, x: e.x - left + PAD, y: e.y - top + y }));
    widest = Math.max(widest, Math.max(...moved.map((e) => rightOf(e, ctx.measure))) - PAD);
    y = Math.max(...moved.map(bottomOf)) + GAP;
    body.push(...moved);
  }
  const width = Math.max(MIN_WIDTH, widest + 2 * PAD);
  const height = y - GAP + PAD;
  const frame: Skeleton = { type: "rectangle", x: 0, y: 0, width, height, strokeColor: INK, backgroundColor: "#ffffff", fillStyle: "solid", strokeWidth: 2, roundness: { type: 3 } };
  const bar: Skeleton[] = cmd.title ? [{ type: "line", x: 0, y: titleLine, width, height: 0, points: [[0, 0], [width, 0]], strokeColor: INK, strokeWidth: 2 }] : [];
  return [frame, ...head, ...bar, ...body];
}
