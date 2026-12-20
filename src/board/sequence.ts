import { arrowFrom, boardLabel, tint, type DrawContext } from "./diagram.ts";
import { FONT, INK, PEN } from "./palette.ts";
import { wrapNicely } from "./text.ts";
import type { BoardCommand, PenColor } from "./types.ts";

type Sequence = Extract<BoardCommand, { type: "draw_sequence" }>;
type Skeleton = Record<string, any> & { type: string };

const LINE = 1.25;
const HEAD = 20;
const TEXT = 18;
const ROW_GAP = 22;
/** Boucle d'une action interne. */
const LOOP_W = 34;
const LOOP_H = 30;
const COLORS: PenColor[] = ["blue", "green", "orange", "purple", "red", "yellow"];
const sum = (list: number[]) => list.reduce((s, x) => s + x, 0);

/**
 * Échanges dans le temps : une colonne par acteur (en-tête, ligne de vie en pointillés) et une flèche
 * horizontale par message, de haut en bas, de la couleur de celui qui l'envoie.
 */
export function drawSequence(d: Sequence, ctx: DrawContext): Skeleton[] {
  const index = new Map(d.actors.map((a, i) => [a.id, i]));
  const color = d.actors.map((a, i) => a.color ?? COLORS[i % COLORS.length]);
  const last = d.actors.length - 1;
  const wrap = (text: string, size: number, max: number) => {
    const lines = wrapNicely(boardLabel(text), max, (s) => ctx.measure(s, size));
    return { text: lines.join("\n"), w: Math.max(...lines.map((l) => ctx.measure(l, size))), h: lines.length * size * LINE };
  };

  const perHead = (ctx.maxWidth - 20 * last) / d.actors.length;
  const heads = d.actors.map((a) => wrap(a.label, HEAD, Math.min(200, perHead - 32)));
  const headW = heads.map((h) => Math.max(Math.min(110, perHead), Math.ceil(h.w) + 32));
  const headH = Math.max(...heads.map((h) => h.h)) + 26;

  // Écart entre colonnes : d'abord les en-têtes, puis la place des messages (320 px au plus par message).
  const min = headW.slice(1).map((w, i) => (headW[i] + w) / 2 + 20);
  const gaps = min.map((m) => Math.max(m, 170));
  let tail = 0; // place à droite de la dernière colonne, pour ses actions internes
  for (const m of d.messages) {
    const [lo, hi] = [index.get(m.from)!, index.get(m.to)!].sort((x, y) => x - y);
    const need = Math.min(320, ctx.measure(boardLabel(m.label), TEXT)) + (lo === hi ? LOOP_W + 24 : 44);
    if (lo === last) {
      tail = Math.max(tail, Math.min(need, 220) - headW[last] / 2);
      continue;
    }
    const end = Math.max(hi, lo + 1);
    const missing = Math.max(0, need - sum(gaps.slice(lo, end)));
    for (let i = lo; i < end; i++) gaps[i] += missing / (end - lo);
  }
  // Trop large : on resserre les écarts sans descendre sous les en-têtes ; les messages passent à la ligne.
  const room = ctx.maxWidth - (headW[0] + headW[last]) / 2 - tail;
  if (sum(gaps) > room) {
    const k = Math.max(0, (room - sum(min)) / Math.max(1, sum(gaps) - sum(min)));
    gaps.forEach((g, i) => (gaps[i] = min[i] + (g - min[i]) * k));
  }
  const x = [headW[0] / 2];
  for (const g of gaps) x.push(x[x.length - 1] + g);

  let y = headH + ROW_GAP;
  const rows = d.messages.flatMap((m): Skeleton[] => {
    const a = index.get(m.from)!;
    const b = index.get(m.to)!;
    const style = { strokeColor: PEN[m.color ?? color[a]], strokeStyle: m.dashed ? "dashed" : "solid" };
    const text = (s: string, left: number, top: number, textAlign: string): Skeleton => ({
      type: "text", x: left, y: top, text: s, fontSize: TEXT, fontFamily: FONT.Excalifont, strokeColor: INK, textAlign,
    });
    if (a === b) {
      const space = (a === last ? headW[last] / 2 + tail : gaps[a]) - LOOP_W - 20;
      const label = wrap(m.label, TEXT, Math.max(70, space));
      const row = Math.max(label.h, LOOP_H);
      const top = y + (row - LOOP_H) / 2;
      const loop = arrowFrom([[x[a] + 3, top], [x[a] + LOOP_W, top], [x[a] + LOOP_W, top + LOOP_H], [x[a] + 3, top + LOOP_H]], { ...style, roundness: null });
      const said = text(label.text, x[a] + LOOP_W + 10, y + (row - label.h) / 2, "left");
      y += row + ROW_GAP;
      return [loop, said];
    }
    const dir = Math.sign(b - a);
    const label = wrap(m.label, TEXT, Math.abs(x[b] - x[a]) - 24);
    const left = (x[a] + x[b] - label.w) / 2;
    const at = y + label.h + 5;
    const arrow = arrowFrom([[x[a] + 4 * dir, at], [x[b] - 4 * dir, at]], style);
    // Message qui passe devant une autre colonne : un fond blanc évite que les pointillés barrent le texte.
    const back: Skeleton[] = Math.abs(a - b) > 1
      ? [{ type: "rectangle", x: left - 4, y, width: label.w + 8, height: label.h, backgroundColor: "#ffffff", strokeColor: "transparent", fillStyle: "solid" }]
      : [];
    const said = text(label.text, left, y, "center");
    y = at + ROW_GAP;
    return [arrow, ...back, said];
  });

  const columns = heads.flatMap((head, i): Skeleton[] => [
    {
      type: "rectangle", x: x[i] - headW[i] / 2, y: 0, width: headW[i], height: headH, ...tint(color[i]), roundness: { type: 3 },
      label: { text: head.text, fontSize: HEAD, fontFamily: FONT.Excalifont, strokeColor: INK },
    },
    { type: "line", x: x[i], y: headH, points: [[0, 0], [0, y - headH]], width: 0, height: y - headH, strokeColor: "#adb5bd", strokeWidth: 2, strokeStyle: "dashed" },
  ]);
  return [...columns, ...rows];
}
