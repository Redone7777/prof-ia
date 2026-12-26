import { boardGlyphs, stepText, toHandwritten } from "./strayTex.ts";
import { drawDiagram } from "./diagram.ts";
import { drawSequence } from "./sequence.ts";
import { drawMockup } from "./mockup.ts";
import { CODE_COLORS, highlightCode, wrapCodeLine } from "./code.ts";
import { ACCENT, FONT, INK, MARKER, PEN } from "./palette.ts";
import { layoutDerivation } from "./derivation.ts";
import { layoutTree } from "./tree.ts";
import type { BinaryFileData } from "@excalidraw/excalidraw/types";
import { texToSvg } from "./math.ts";
import { wrapNicely, wrapText } from "./text.ts";
import type { BoardCommand, Box, MarkKind, PenColor } from "./types.ts";

export { ACCENT, FONT, INK, MARKER, PEN } from "./palette.ts";
const LINE_HEIGHT = 1.25;
const STEP_SIZE = 28;
const STEP_INDENT = 44;

export type Skeleton = Record<string, any> & { type: string };
export type BlockCommand = Exclude<BoardCommand, { type: "highlight" | "new_section" }>;

export interface RenderContext {
  /** Largeur d'un texte ; `font` : valeur de FONT, Excalifont par défaut. */
  measure: (s: string, fontSize: number, font?: number) => number;
  columnWidth: number;
  /** Hauteur visible du tableau, pour choisir le sens des schémas. */
  viewHeight?: number;
}

/** Les textes restent étroits pour se lire facilement ; seuls schémas, arbres et code prennent toute la largeur. */
export const TEXT_WIDTH = 760;

export interface Rendered {
  elements: Skeleton[];
  files: BinaryFileData[];
  size: { width: number; height: number };
  /** Pour du code : place de chaque ligne source (une ligne trop longue en occupe plusieurs). */
  lines?: Box[];
}

/** "a $x$ b" → "\text{a }x\text{ b}" ; null s'il n'y a pas de maths. */
export function splitTex(text: string): string | null {
  if (!/\$[^$]+\$/.test(text)) return null;
  return text
    .split(/(\$[^$]+\$)/)
    .filter(Boolean)
    .map((part) => (part.startsWith("$") ? part.slice(1, -1) : `\\text{${part.replace(/([{}\\])/g, "\\$1")}}`))
    .join("");
}

let fileCounter = 0;
/** Formule en image ; réduite proportionnellement si elle dépasse maxWidth. */
function svgImage(latex: string, x: number, y: number, maxWidth: number, color = INK): { element: Skeleton; file: BinaryFileData; width: number; height: number } {
  const tex = texToSvg(latex);
  const scale = Math.min(1, maxWidth / tex.width);
  // MathJax dessine en « currentColor », noir dans une image : on y met la couleur du stylo.
  const svg = tex.svg.split("currentColor").join(color);
  const width = Math.floor(tex.width * scale);
  const height = Math.ceil(tex.height * scale);
  const id = `tex-${Date.now().toString(36)}-${fileCounter++}` as BinaryFileData["id"];
  const dataURL = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}` as BinaryFileData["dataURL"];
  return {
    element: { type: "image", fileId: id, x, y, width, height, customData: { natural: [tex.width, tex.height] } } as Skeleton,
    file: { id, dataURL, mimeType: "image/svg+xml", created: Date.now() } as BinaryFileData,
    width,
    height,
  };
}

/** Un texte peut rétrécir jusqu'à cette part de sa taille pour éviter une coupure. */
const MIN_SHRINK = 0.72;

/** Plus grande taille (entière) qui évite de couper le texte ; la taille normale s'il faut le couper de toute façon. */
function fitSize(lines: string[], size: number, maxWidth: number, measure: (s: string, size: number) => number): number {
  for (let s = size; s >= size * MIN_SHRINK; s--) if (lines.every((l) => measure(l, s) <= maxWidth)) return s;
  return size;
}

function textBlock(raw: string, x: number, y: number, size: number, maxWidth: number, ctx: RenderContext, extra: Record<string, unknown> = {}) {
  const text = boardGlyphs(raw);
  const fontSize = fitSize(text.split("\n"), size, maxWidth, ctx.measure);
  const lines = wrapNicely(text, maxWidth, (s) => ctx.measure(s, fontSize));
  const width = Math.min(maxWidth, Math.max(...lines.map((l) => ctx.measure(l, fontSize)), 1));
  const height = Math.ceil(lines.length * fontSize * LINE_HEIGHT);
  const element = {
    type: "text", x, y, text: lines.join("\n"), fontSize, fontFamily: FONT.Excalifont, strokeColor: INK, ...extra,
  } as Skeleton;
  return { element, width, height };
}

const result = (elements: Skeleton[], files: BinaryFileData[], width: number, height: number): Rendered => ({
  elements, files, size: { width: Math.ceil(width), height: Math.ceil(height) },
});

/** Traduit une commande en éléments Excalidraw placés à partir de (0, 0). */
export async function renderCommand(cmd: BlockCommand, ctx: RenderContext): Promise<Rendered> {
  const W = ctx.columnWidth;
  const T = Math.min(W, TEXT_WIDTH);
  const ink = "color" in cmd && cmd.color ? PEN[cmd.color] : INK;
  switch (cmd.type) {
    case "write_step": {
      // Numéro séparé du cercle : un label ferait grandir le cercle (Excalidraw l'adapte au texte).
      const label = String(cmd.number);
      const numSize = 18;
      const circle: Skeleton = { type: "ellipse", x: 0, y: 2, width: 30, height: 30, strokeColor: ink, strokeWidth: 2 } as Skeleton;
      const num: Skeleton = {
        type: "text", text: label, fontSize: numSize, fontFamily: FONT.Excalifont, strokeColor: ink,
        x: 15 - ctx.measure(label, numSize) / 2, y: 17 - (numSize * LINE_HEIGHT) / 2,
      } as Skeleton;
      const badge = [circle, num];
      const text = stepText(cmd.text);
      const tex = splitTex(text);
      if (tex) {
        const img = svgImage(tex, STEP_INDENT, 0, T - STEP_INDENT, ink);
        return result([...badge, img.element], [img.file], STEP_INDENT + img.width, Math.max(34, img.height));
      }
      const t = textBlock(text, STEP_INDENT, 0, STEP_SIZE, T - STEP_INDENT, ctx, { strokeColor: ink });
      const oneLine = STEP_SIZE * LINE_HEIGHT;
      if (t.height < oneLine) t.element.y = (oneLine - t.height) / 2; // texte rétréci : centré sur le numéro
      return result([...badge, t.element], [], STEP_INDENT + t.width, Math.max(34, t.height));
    }
    case "write_formula": {
      const img = svgImage(cmd.latex, 0, 0, T, ink);
      return result([img.element], [img.file], img.width, img.height);
    }
    case "write_text": {
      if (cmd.style === "keyword") {
        const pad = 12;
        const t = textBlock(toHandwritten(cmd.text), pad, pad, 24, T - 2 * pad, ctx, { strokeColor: ink });
        const frame: Skeleton = { type: "rectangle", x: 0, y: 0, width: t.width + 2 * pad, height: t.height + 2 * pad, strokeColor: ink, strokeWidth: 2, roundness: { type: 3 } } as Skeleton;
        return result([frame, t.element], [], t.width + 2 * pad, t.height + 2 * pad);
      }
      if (cmd.style === "title") {
        const t = textBlock(toHandwritten(cmd.text), 0, 0, 30, T, ctx, { strokeColor: ink });
        const rule: Skeleton = { type: "line", x: 0, y: t.height + 4, points: [[0, 0], [t.width, 0]], strokeColor: ink, strokeWidth: 2 } as Skeleton;
        return result([t.element, rule], [], t.width, t.height + 8);
      }
      const t = textBlock(toHandwritten(cmd.text), 0, 0, 22, T, ctx, { strokeColor: cmd.color ? ink : "#c2410c" });
      return result([t.element], [], t.width, t.height);
    }
    case "write_code": {
      const pad = 14;
      const measure = (s: string, fontSize: number) => ctx.measure(s, fontSize, FONT.ComicShanns);
      const source = cmd.code.replace(/\t/g, "    ").split("\n");
      // Le code rétrécit un peu pour tenir, jamais sous 15 px : en dessous, il passe à la ligne.
      const fitted = fitSize(source, 18, W - 2 * pad, measure);
      const size = fitted < 15 ? 18 : fitted;
      // La police du code a des caractères de même largeur : chaque morceau coloré se place à sa colonne.
      const char = measure("M".repeat(40), size) / 40;
      const maxCols = Math.max(8, Math.floor((W - 2 * pad) / char));
      const wrapped = highlightCode(cmd.code, cmd.language).map((l) => wrapCodeLine(l, maxCols));
      const lines = wrapped.flat();
      const cols = Math.max(...lines.map((l) => l.reduce((n, t) => n + t.text.length, 0)));
      const width = Math.min(W, Math.max(cols * char, 40) + 2 * pad);
      const lineH = size * LINE_HEIGHT;
      const height = Math.ceil(lines.length * lineH) + 2 * pad;
      const pieces: Skeleton[] = [];
      lines.forEach((line, row) => {
        let col = 0;
        for (const t of line) {
          const lead = t.text.length - t.text.trimStart().length;
          const shown = t.text.trim();
          if (shown) {
            pieces.push({ type: "text", x: pad + (col + lead) * char, y: pad + row * lineH, text: shown, fontSize: size, fontFamily: FONT.ComicShanns, strokeColor: t.kind === "plain" ? ink : CODE_COLORS[t.kind] } as Skeleton);
          }
          col += t.text.length;
        }
      });
      let row = 0;
      const sourceLines = wrapped.map((rows) => {
        const textCols = Math.max(...rows.map((r) => r.reduce((n, t) => n + t.text.length, 0)));
        const indent = rows[0].reduce((n, t) => n + t.text.length, 0) - rows[0].map((t) => t.text).join("").trimStart().length;
        const box = { x: pad + indent * char, y: pad + row * lineH, width: Math.max(char, (textCols - indent) * char), height: rows.length * lineH };
        row += rows.length;
        return box;
      });
      return { ...result([
        { type: "rectangle", x: 0, y: 0, width, height, backgroundColor: "#f1f3f5", fillStyle: "solid", strokeColor: "#ced4da", roundness: { type: 3 } } as Skeleton,
        ...pieces,
      ], [], width, height), lines: sourceLines };
    }
    case "write_derivation": {
      // Jugements écrits à la main quand ils s'écrivent en symboles (sinon en formule), barres en traits, règles à droite.
      const JUDG_SIZE = 22;
      const RULE_SIZE = 20;
      const lineH = (size: number) => Math.ceil(size * LINE_HEIGHT);
      type Look = { image: ReturnType<typeof svgImage> } | { text: string; width: number };
      const look = new Map<string, Look>(cmd.nodes.map((n): [string, Look] => {
        const shown = stepText(`$${n.judgment}$`);
        if (/\$/.test(shown)) return [n.judgment, { image: svgImage(n.judgment, 0, 0, Infinity, ink) }];
        const text = boardGlyphs(shown);
        return [n.judgment, { text, width: ctx.measure(text, JUDG_SIZE) }];
      }));
      const lay = layoutDerivation(
        cmd.nodes,
        (tex) => {
          const l = look.get(tex)!;
          return "image" in l ? { width: l.image.width, height: l.image.height } : { width: l.width, height: lineH(JUDG_SIZE) };
        },
        (t) => ctx.measure(t, RULE_SIZE),
        lineH(RULE_SIZE),
      );
      const files: BinaryFileData[] = [];
      const elements: Skeleton[] = lay.items.map((it) => {
        if (it.kind === "judgment") {
          const l = look.get(it.node.judgment)!;
          if ("image" in l) {
            files.push(l.image.file);
            return { ...l.image.element, x: it.x, y: it.y } as Skeleton;
          }
          return { type: "text", x: it.x, y: it.y, text: l.text, fontSize: JUDG_SIZE, fontFamily: FONT.Excalifont, strokeColor: ink } as Skeleton;
        }
        if (it.kind === "bar") return { type: "line", x: it.x, y: it.y, points: [[0, 0], [it.width, 0]], strokeColor: ink, strokeWidth: 2 } as Skeleton;
        return { type: "text", x: it.x, y: it.y, text: boardGlyphs(it.text), fontSize: RULE_SIZE, fontFamily: FONT.Excalifont, strokeColor: ink } as Skeleton;
      });
      return normalizeDiagram(elements, files, W, ctx, 0);
    }
    case "draw_tree": {
      // Arbre syntaxique écrit à la main : étiquettes en Excalifont, simples traits parent → enfant.
      const SIZE = 22;
      const texts = new Map(cmd.nodes.map((n) => [n.id, boardGlyphs(stepText(n.label))]));
      const lay = layoutTree(
        cmd.nodes.map((n) => ({ ...n, label: texts.get(n.id)! })),
        (label) => ctx.measure(label, SIZE),
        Math.ceil(SIZE * LINE_HEIGHT),
      );
      const elements: Skeleton[] = lay.items.map((it) =>
        it.kind === "label"
          ? ({ type: "text", x: it.x, y: it.y, text: it.node.label, fontSize: SIZE, fontFamily: FONT.Excalifont, strokeColor: ink } as Skeleton)
          : ({ type: "line", x: it.x1, y: it.y1, points: [[0, 0], [it.x2 - it.x1, it.y2 - it.y1]], strokeColor: ink, strokeWidth: 1.5 } as Skeleton),
      );
      return normalizeDiagram(elements, [], W, ctx, 0);
    }
    case "draw_diagram":
      return normalizeDiagram(drawDiagram(cmd, { measure: ctx.measure, maxWidth: W, maxHeight: ctx.viewHeight }), [], W, ctx);
    case "draw_sequence":
      return normalizeDiagram(drawSequence(cmd, { measure: ctx.measure, maxWidth: W }), [], W, ctx);
    case "draw_mockup":
      return normalizeDiagram(drawMockup(cmd, { measure: ctx.measure }), [], W, ctx);
  }
}

/**
 * Vrais bords d'un élément. Un trait se mesure à ses points : Excalidraw donne 100 px de large
 * à un trait sans largeur déclarée, et un trait peut partir vers la gauche.
 */
export function edgesOf(e: Record<string, any>, width: number, height: number) {
  const x: number = e.x ?? 0;
  const y: number = e.y ?? 0;
  const points = e.points as number[][] | undefined;
  const xs = points?.map((p) => p[0]) ?? [0, width];
  const ys = points?.map((p) => p[1]) ?? [0, height];
  return { left: x + Math.min(...xs), top: y + Math.min(...ys), right: x + Math.max(...xs), bottom: y + Math.max(...ys) };
}

/** Cale un schéma en (0, 0) et le réduit à la largeur donnée. `minFont` : taille de texte plancher (0 = proportionnel). */
function normalizeDiagram(elements: Skeleton[], files: BinaryFileData[], maxWidth: number, ctx: RenderContext, minFont = 12): Rendered {
  if (elements.length === 0) return result([], files, 0, 0);
  const edges = elements.map((e) => {
    const isText = e.type === "text" && e.width === undefined;
    const lines = isText ? String(e.text).split("\n") : [];
    const size = e.fontSize ?? 20;
    return edgesOf(
      e,
      isText ? Math.max(...lines.map((l) => ctx.measure(l, size))) : (e.width ?? 0),
      isText ? lines.length * size * LINE_HEIGHT : (e.height ?? 0),
    );
  });
  const left = Math.min(...edges.map((b) => b.left));
  const top = Math.min(...edges.map((b) => b.top));
  const right = Math.max(...edges.map((b) => b.right));
  const bottom = Math.max(...edges.map((b) => b.bottom));
  const scale = Math.min(1, maxWidth / Math.max(1, right - left));
  const out = elements.map((e, i) => {
    // Excalidraw place un texte centré par son milieu ; partout ailleurs, x est son bord gauche.
    const x = e.type === "text" && e.textAlign === "center" ? (edges[i].left + edges[i].right) / 2 : (e.x ?? 0);
    const c: Skeleton = { ...e, x: (x - left) * scale, y: ((e.y ?? 0) - top) * scale };
    if (e.width !== undefined) c.width = e.width * scale;
    if (e.height !== undefined) c.height = e.height * scale;
    if (e.points) c.points = e.points.map(([px, py]: number[]) => [px * scale, py * scale]);
    if (e.fontSize) c.fontSize = Math.max(minFont, e.fontSize * scale);
    if (e.label?.fontSize) c.label = { ...e.label, fontSize: Math.max(12, e.label.fontSize * scale) };
    return c;
  });
  return result(out, files, (right - left) * scale, (bottom - top) * scale);
}

/** Marquage d'un élément existant, en coordonnées du tableau. */
export function renderHighlight(kind: MarkKind, t: Box, color?: PenColor): Skeleton[] {
  if (kind === "marker") {
    // Surligneur : fluo pâle sans contour, un peu plus grand que la cible (posé derrière elle).
    const mx = 8, my = 4;
    return [{
      type: "rectangle", x: t.x - mx, y: t.y - my, width: t.width + 2 * mx, height: t.height + 2 * my,
      strokeColor: "transparent", backgroundColor: MARKER[color ?? "yellow"], fillStyle: "solid", roughness: 1, roundness: { type: 3 },
    } as Skeleton];
  }
  const base = { strokeColor: color ? PEN[color] : ACCENT, strokeWidth: 2.5 };
  if (kind === "circle") {
    const m = 14;
    return [{ type: "ellipse", x: t.x - m * 1.6, y: t.y - m, width: t.width + m * 3.2, height: t.height + 2 * m, ...base } as Skeleton];
  }
  if (kind === "underline") {
    return [{ type: "line", x: t.x, y: t.y + t.height + 6, points: [[0, 0], [t.width, 0]], ...base } as Skeleton];
  }
  const startX = t.x + t.width + 90;
  const y = t.y + t.height / 2;
  return [{ type: "arrow", x: startX, y, points: [[0, 0], [-80, 0]], endArrowhead: "arrow", ...base } as Skeleton];
}

