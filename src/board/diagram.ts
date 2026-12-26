import { graphlib, layout } from "@dagrejs/dagre";
import { figure, figureWidth, type Figure } from "./library.ts";
import { FONT, INK, MARKER, PEN } from "./palette.ts";
import { boardGlyphs, stepText } from "./strayTex.ts";
import { wrapNicely } from "./text.ts";
import type { BoardCommand, Box, DiagramEdge, DiagramNode, DiagramShape, PenColor } from "./types.ts";

type Diagram = Extract<BoardCommand, { type: "draw_diagram" }>;
type Direction = Diagram["direction"];
/** SNAKE : une suite d'étapes sur plusieurs lignes, en zigzag, quand elle est trop longue pour une seule. */
type Arrangement = Direction | "SNAKE";
type Skeleton = Record<string, any> & { type: string };
type Pt = [number, number];
export interface DrawContext {
  measure: (s: string, fontSize: number) => number;
  maxWidth: number;
  /** Hauteur visible du tableau : un schéma plus haut se lit mal, mieux vaut l'étaler en largeur. */
  maxHeight?: number;
}

const LINE = 1.25;
/** Vide entre une forme et la pointe de la flèche. */
const GAP = 5;
/** Boucle d'un nœud sur lui-même : hauteur de l'arc. */
const LOOP = 34;
/** Écart entre les deux cercles d'un état final. */
const RING = 6;
const ZONE_PAD = 16;
const ZONE_HEAD = 28;
const ZONES = ["#dbe4ff", "#d3f9d8", "#e5dbff", "#fff3bf"];
/** Sans couleur demandée : décision en jaune, état final en vert, le reste en bleu. */
const SHAPE_COLOR: Record<DiagramShape, PenColor> = { box: "blue", round: "blue", circle: "blue", double_circle: "green", diamond: "yellow", person: "black", woman: "black", man: "black" };

/** Remplissage pastel et contour de la même couleur (noir : fond blanc). */
export const tint = (color: PenColor) => ({ strokeColor: PEN[color], backgroundColor: color === "black" ? "#ffffff" : MARKER[color], fillStyle: "solid", strokeWidth: 2 });
export const boardLabel = (text: string) => boardGlyphs(stepText(text));
const isRound = (s: DiagramShape) => s === "circle" || s === "double_circle";
const isBox = (s: DiagramShape) => s === "box" || s === "round";
const isPerson = (s: DiagramShape): s is Figure => s === "person" || s === "woman" || s === "man";
/** Hauteur d'un personnage, en tailles de texte. */
const FIGURE = 4.2;

/** Rectangle donné par son centre. */
interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Shape extends Area {
  node: DiagramNode;
  text: string;
  /** Étiquettes de ses boucles, réunies (null : pas de boucle). */
  loop: string | null;
  /** Largeur du texte (personnage : son nom est écrit dessous, centré). */
  tw: number;
  /** Personnage : largeur de son corps ; les flèches partent du corps, pas du nom plus large. */
  body?: number;
}
interface Candidate {
  elements: Skeleton[];
  width: number;
  height: number;
  /** Les zones n'attrapent pas d'autre nœud. */
  clean: boolean;
}

/**
 * Dessine un schéma : formes pastel de taille régulière placées par dagre, flèches de bord à bord.
 * On garde le premier essai qui tient en largeur et, si possible, dans la hauteur de l'écran : texte un peu
 * plus petit, puis l'autre sens. Si rien ne tient en largeur, on prend le moins large, qui sera réduit.
 */
export function drawDiagram(d: Diagram, ctx: DrawContext): Skeleton[] {
  const other: Direction = d.direction === "LR" ? "TD" : "LR";
  const snake: [Arrangement, number][] = chainOrder(d) ? [["SNAKE", 20], ["SNAKE", 18]] : [];
  const plans: [Arrangement, number][] = [[d.direction, 20], [d.direction, 18], [other, 20], [other, 18], ...snake, [d.direction, 16], [other, 16]];
  const tried = plans.map(([direction, size]) => attempt(d, direction, size, ctx, true));
  const fits = tried.filter((c) => c.clean && c.width <= ctx.maxWidth);
  const choice = fits.find((c) => !ctx.maxHeight || c.height <= ctx.maxHeight) ?? fits[0];
  if (choice) return choice.elements;
  let best: Candidate | undefined;
  for (const [i, [direction, size]] of plans.entries()) {
    const c = tried[i].clean ? tried[i] : attempt(d, direction, size, ctx, false);
    if (!best || Math.max(c.width, ctx.maxWidth) < Math.max(best.width, ctx.maxWidth)) best = c;
  }
  return best!.elements;
}

function shapesOf(d: Diagram, size: number, ctx: DrawContext): Shape[] {
  const wrapAt = (shape: DiagramShape) => size * (isBox(shape) ? 11 : shape === "diamond" ? 7 : isPerson(shape) ? 8 : 5.5);
  const shapes = d.nodes.map((node): Shape => {
    const lines = wrapNicely(boardLabel(node.label), wrapAt(node.shape), (s) => ctx.measure(s, size));
    const tw = Math.max(...lines.map((l) => ctx.measure(l, size)));
    const th = lines.length * size * LINE;
    const loops = d.edges.filter((e) => e.from === node.id && e.to === node.id);
    const loop = loops.length ? loops.map((e) => (e.label ? boardLabel(e.label) : "")).filter(Boolean).join(", ") : null;
    // Marges d'Excalidraw : le texte tient dans le rectangle inscrit de l'ellipse ou du losange.
    const [w, h] = isPerson(node.shape) ? [Math.max(figureWidth(node.shape, FIGURE * size), tw) + 8, FIGURE * size + 6 + th]
      : node.shape === "diamond" ? [Math.max(110, 2 * (tw + 14)), Math.max(84, 2 * (th + 14))]
      : isRound(node.shape) ? [Math.SQRT2 * (tw + 14), Math.SQRT2 * (th + 14)]
      : [tw + 44, th + 30];
    const body = isPerson(node.shape) ? figureWidth(node.shape, FIGURE * size) + 8 : undefined;
    return { node, text: lines.join("\n"), tw, w: Math.ceil(w), h: Math.ceil(h), loop, x: 0, y: 0, ...(body ? { body } : {}) };
  });
  // Tailles régulières : mêmes boîtes, mêmes cercles.
  const boxes = shapes.filter((s) => isBox(s.node.shape));
  const boxSize = { w: Math.max(96, ...boxes.map((s) => s.w)), h: Math.max(54, ...boxes.map((s) => s.h)) };
  for (const s of boxes) Object.assign(s, boxSize);
  const circles = shapes.filter((s) => isRound(s.node.shape));
  const diameter = Math.max(64, ...circles.flatMap((s) => [s.w, s.h]));
  for (const s of circles) Object.assign(s, { w: diameter, h: diameter });
  return shapes;
}

const ringOf = (s: Shape) => (s.node.shape === "double_circle" ? RING : 0);

/** Point du bord de la forme, en partant de son centre vers `to`, avec un petit vide. */
function edgePoint(s: Shape, [tx, ty]: Pt): Pt {
  const dx = tx - s.x;
  const dy = ty - s.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return [s.x, s.y];
  const a = (s.body ?? s.w) / 2 + ringOf(s);
  const b = s.h / 2 + ringOf(s);
  const k = s.node.shape === "diamond" ? 1 / (Math.abs(dx) / a + Math.abs(dy) / b)
    : isBox(s.node.shape) || isPerson(s.node.shape) ? Math.min(dx ? a / Math.abs(dx) : Infinity, dy ? b / Math.abs(dy) : Infinity)
    : 1 / Math.hypot(dx / a, dy / b);
  const t = k + GAP / len;
  return [s.x + dx * t, s.y + dy * t];
}

/** Le segment passe-t-il à travers le rectangle (avec une marge) ? */
function crosses(s: Area, [x1, y1]: Pt, [x2, y2]: Pt, m = 10): boolean {
  let t0 = 0;
  let t1 = 1;
  for (const [p, d, lo, hi] of [[x1, x2 - x1, s.x - s.w / 2 - m, s.x + s.w / 2 + m], [y1, y2 - y1, s.y - s.h / 2 - m, s.y + s.h / 2 + m]]) {
    if (d === 0) {
      if (p < lo || p > hi) return false;
      continue;
    }
    const a = (lo - p) / d;
    const b = (hi - p) / d;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  return t0 < t1;
}

function attempt(d: Diagram, direction: Arrangement, size: number, ctx: DrawContext, withZones: boolean): Candidate {
  const LR = direction !== "TD";
  const small = Math.max(16, size - 2);
  const shapes = shapesOf(d, size, ctx);
  const byId = new Map(shapes.map((s) => [s.node.id, s]));
  const groups = withZones ? [...new Set(d.nodes.map((n) => n.group).filter((g): g is string => !!g))] : [];
  const edges = d.edges.filter((e) => e.from !== e.to);
  const labels = edges.map((e) => {
    if (!e.label) return null;
    const lines = wrapNicely(boardLabel(e.label), small * 10, (s) => ctx.measure(s, small));
    return { text: lines.join("\n"), w: Math.max(...lines.map((l) => ctx.measure(l, small))), h: lines.length * small * LINE };
  });
  // Une boucle se dessine au-dessus du nœud (LR) ou à sa droite (TD) : on réserve la place.
  const loopSize = (s: Shape) => (s.loop === null ? 0 : LOOP + ringOf(s) + (s.loop ? (LR ? small * LINE : ctx.measure(s.loop, small) + 8) : 0));

  const g = new graphlib.Graph({ multigraph: true, compound: true });
  g.setGraph({ rankdir: LR ? "LR" : "TB", nodesep: groups.length ? 60 : 40, ranksep: groups.length ? 84 : 60, edgesep: 24 });
  for (const s of shapes) {
    const extra = 2 * loopSize(s);
    g.setNode(s.node.id, { width: s.w + 2 * ringOf(s) + (LR ? 0 : extra), height: s.h + 2 * ringOf(s) + (LR ? extra : 0) });
  }
  const zoneId = (i: number) => `zone:${i}`;
  groups.forEach((_, i) => g.setNode(zoneId(i), {}));
  for (const n of d.nodes) if (n.group && groups.includes(n.group)) g.setParent(n.id, zoneId(groups.indexOf(n.group)));
  edges.forEach((e, i) => {
    const l = labels[i];
    g.setEdge(e.from, e.to, l ? { width: l.w + (LR ? 56 : 12), height: l.h + (LR ? 8 : 44), labelpos: "c" } : {}, String(i));
  });
  layout(g);
  for (const s of shapes) {
    const p = g.node(s.node.id) as { x: number; y: number };
    s.x = p.x;
    s.y = p.y;
  }
  let laid = (i: number) => g.edge({ v: edges[i].from, w: edges[i].to, name: String(i) }) as { points: { x: number; y: number }[]; x: number; y: number };
  if (direction === "SNAKE") laid = zigzag(shapes, byId, edges, labels, chainOrder(d)!, ctx.maxWidth);

  // Fonds de zone, derrière tout le reste.
  const zones = groups.map((name) => {
    const own = shapes.filter((s) => s.node.group === name);
    const up = LR ? Math.max(...own.map(loopSize)) : 0;
    const side = LR ? 0 : Math.max(...own.map(loopSize));
    const x = Math.min(...own.map((s) => s.x - s.w / 2)) - ZONE_PAD;
    const y = Math.min(...own.map((s) => s.y - s.h / 2)) - ZONE_HEAD - ZONE_PAD / 2 - up;
    const right = Math.max(x + 12 + ctx.measure(name, 16), ...own.map((s) => s.x + s.w / 2 + side)) + ZONE_PAD;
    const bottom = Math.max(...own.map((s) => s.y + s.h / 2)) + ZONE_PAD;
    return { name, x, y, width: right - x, height: bottom - y };
  });

  // Tracés des flèches : chacune évite les autres nœuds et les étiquettes des autres flèches.
  const spots = labels.map((l, i): Area | null => (l ? { x: laid(i).x, y: laid(i).y, w: l.w, h: l.h } : null));
  const paths = edges.map((e, i): Pt[] => {
    const [from, to] = [byId.get(e.from)!, byId.get(e.to)!];
    const obstacles = [...shapes.filter((s) => s !== from && s !== to), ...spots.filter((s, j): s is Area => !!s && j !== i)];
    const alone = edges.filter((o) => (o.from === e.from && o.to === e.to) || (o.from === e.to && o.to === e.from)).length === 1;
    const via = laid(i).points.slice(1, -1).map((p): Pt => [p.x, p.y]);
    const { path, at } = route(from, to, via, spots[i], alone, obstacles);
    if (at) Object.assign(spots[i]!, { x: at[0], y: at[1] });
    return path;
  });

  const hit = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  const clean = zones.every((z, i) =>
    zones.every((o, j) => i === j || !hit(z, o)) &&
    shapes.every((s) => s.node.group === z.name || !hit(z, { x: s.x - s.w / 2, y: s.y - s.h / 2, width: s.w, height: s.h })));
  const elements: Skeleton[] = zones.flatMap((z, i): Skeleton[] => {
    // Titre en haut à gauche, ou à droite si une flèche passe à gauche.
    const w = ctx.measure(z.name, 16);
    const corner = [z.x + 12, z.x + z.width - 12 - w].find((x) => !paths.some((p) => p.some((pt, k) => k > 0 && crosses({ x: x + w / 2, y: z.y + 18, w, h: 20 }, p[k - 1], pt, 4))));
    return [
      { type: "rectangle", x: z.x, y: z.y, width: z.width, height: z.height, backgroundColor: ZONES[i % ZONES.length], strokeColor: "#adb5bd", strokeWidth: 1, fillStyle: "solid", opacity: 45, roundness: { type: 3 } },
      { type: "text", x: corner ?? z.x + 12, y: z.y + 8, text: boardLabel(z.name), fontSize: 16, fontFamily: FONT.Excalifont, strokeColor: "#495057" },
    ];
  });

  // Chaque nœud, puis les flèches dont les deux bouts sont dessinés : le schéma se construit sous les yeux.
  const drawn = new Set<string>();
  const left = new Set(edges.keys());
  for (const s of shapes) {
    elements.push(...shapeElements(s, d, size));
    if (s.loop !== null) elements.push(...loopElements(s, LR, small, ctx));
    drawn.add(s.node.id);
    for (const i of [...left]) {
      const e = edges[i];
      if (!drawn.has(e.from) || !drawn.has(e.to)) continue;
      left.delete(i);
      elements.push(edgeElement(e, paths[i], labels[i]?.text, small));
    }
  }
  const xs = elements.flatMap((e) => (e.points ? e.points.map((p: Pt) => e.x + p[0]) : [e.x, e.x + (e.width ?? ctx.measure(e.text, e.fontSize))]));
  for (const s of spots) if (s) xs.push(s.x - s.w / 2, s.x + s.w / 2);
  const ys = elements.flatMap((e) => (e.points ? e.points.map((p: Pt) => e.y + p[1]) : [e.y, e.y + (e.height ?? e.fontSize * LINE)]));
  for (const s of spots) if (s) ys.push(s.y - s.h / 2, s.y + s.h / 2);
  return { elements, width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys), clean };
}

const middle = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/**
 * Tracé d'une flèche : tout droit si la voie est libre, sinon par les points de dagre (`via`).
 * Excalidraw écrit l'étiquette sur le point du milieu : elle y tombe toujours (`at`).
 */
function route(from: Shape, to: Shape, via: Pt[], spot: Area | null, alone: boolean, obstacles: Area[]): { path: Pt[]; at?: Pt } {
  const free = (a: Pt, b: Pt) => obstacles.every((s) => !crosses(s, a, b));
  const a: Pt = [from.x, from.y];
  const b: Pt = [to.x, to.y];
  const ends: [Pt, Pt] = [edgePoint(from, b), edgePoint(to, a)];
  const straight = alone && free(a, b);
  if (!spot) {
    if (via.length === 0 || straight) return { path: ends };
    const mid = via[Math.floor(via.length / 2)];
    const pts = free(a, mid) && free(mid, b) ? [mid] : via;
    return { path: [edgePoint(from, pts[0]), ...pts, edgePoint(to, pts[pts.length - 1])] };
  }
  const mid = middle(...ends);
  const touches = (s: Area) => Math.abs(s.x - mid[0]) < (s.w + spot.w) / 2 + 4 && Math.abs(s.y - mid[1]) < (s.h + spot.h) / 2 + 4;
  if (straight && ![from, to, ...obstacles].some(touches)) return { path: [ends[0], mid, ends[1]], at: mid };
  const label: Pt = [spot.x, spot.y];
  const far = (p: Pt) => Math.hypot(p[0] - label[0], p[1] - label[1]);
  const at = via.reduce((best, p, i) => (far(p) < far(via[best]) ? i : best), 0);
  const before = free(a, label) ? [] : via.slice(0, at);
  const after = free(label, b) ? [] : via.slice(at + 1);
  const head: Pt[] = [edgePoint(from, before[0] ?? label), ...before];
  const tail: Pt[] = [...after, edgePoint(to, after[after.length - 1] ?? label)];
  while (head.length < tail.length) head.splice(1, 0, middle(head[0], head[1] ?? label));
  while (tail.length < head.length) tail.splice(tail.length - 1, 0, middle(tail[tail.length - 2] ?? label, tail[tail.length - 1]));
  return { path: [...head, label, ...tail], at: label };
}

function shapeElements(s: Shape, d: Diagram, size: number): Skeleton[] {
  const { shape, id } = s.node;
  if (isPerson(shape)) return personElements(s, shape, d, size);
  const base = { x: s.x - s.w / 2, y: s.y - s.h / 2, width: s.w, height: s.h, ...tint(s.node.color ?? d.color ?? SHAPE_COLOR[shape]) };
  const main: Skeleton = {
    ...base,
    type: isRound(shape) ? "ellipse" : shape === "diamond" ? "diamond" : "rectangle",
    id: `n-${id}`,
    roundness: isRound(shape) ? null : { type: shape === "diamond" ? 2 : 3 },
    label: { text: s.text, fontSize: size, fontFamily: FONT.Excalifont, strokeColor: INK },
  };
  if (shape !== "double_circle") return [main];
  const groupIds = [`g-${id}`];
  const ring: Skeleton = { ...base, type: "ellipse", x: base.x - RING, y: base.y - RING, width: s.w + 2 * RING, height: s.h + 2 * RING, backgroundColor: "transparent", groupIds };
  return [{ ...main, groupIds }, ring];
}

/** Personnage de la bibliothèque, son nom centré dessous ; les deux bougent ensemble. */
function personElements(s: Shape, kind: Figure, d: Diagram, size: number): Skeleton[] {
  const groupIds = [`g-${s.node.id}`];
  const height = FIGURE * size;
  const top = s.y - s.h / 2;
  const ink = PEN[s.node.color ?? d.color ?? SHAPE_COLOR[kind]];
  const body = figure(kind, { x: s.x - figureWidth(kind, height) / 2, y: top, height }, ink);
  const name: Skeleton = { type: "text", text: s.text, fontSize: size, fontFamily: FONT.Excalifont, strokeColor: INK, textAlign: "center", x: s.x - s.tw / 2, y: top + height + 6 };
  return [...body, name].map((e) => ({ ...e, groupIds }));
}

/** Boucle : un arc au-dessus du nœud, ou tourné vers la droite dans un schéma vertical. */
function loopElements(s: Shape, up: boolean, size: number, ctx: DrawContext): Skeleton[] {
  const spread = Math.min(s.w, s.h) * 0.2;
  const radius = (up ? s.h : s.w) / 2 + ringOf(s);
  const across = (up ? s.w : s.h) / 2 + ringOf(s);
  const base = GAP + (isRound(s.node.shape) ? radius * Math.sqrt(1 - (spread / across) ** 2) : s.node.shape === "diamond" ? radius * (1 - spread / across) : radius);
  const top = radius + LOOP - 6;
  const turn = ([side, out]: Pt): Pt => (up ? [s.x + side, s.y - out] : [s.x + out, s.y + side]);
  const path: Pt[] = [[-spread, base], [-spread * 1.7, top - 8], [0, top], [spread * 1.7, top - 8], [spread, base]];
  const arrow = arrowFrom(path.map(turn), { strokeColor: INK });
  if (!s.loop) return [arrow];
  const [x, y] = turn([0, top]);
  return [arrow, {
    type: "text", text: s.loop, fontSize: size, fontFamily: FONT.Excalifont, strokeColor: INK,
    x: up ? x - ctx.measure(s.loop, size) / 2 : x + 8, y: up ? y - size * LINE - 3 : y - (size * LINE) / 2,
  }];
}

/** Flèche passant par des points donnés en coordonnées du schéma. */
export function arrowFrom(path: Pt[], extra: Record<string, unknown>): Skeleton {
  const [x, y] = path[0];
  const points = path.map(([px, py]): Pt => [px - x, py - y]);
  const span = (k: 0 | 1) => Math.max(...points.map((p) => p[k])) - Math.min(...points.map((p) => p[k]));
  return {
    type: "arrow", x, y, points, width: span(0), height: span(1), strokeWidth: 2, strokeStyle: "solid", startArrowhead: null, endArrowhead: "arrow",
    roundness: points.length > 2 ? { type: 2 } : null, ...extra,
  };
}

function edgeElement(e: DiagramEdge, path: Pt[], label: string | undefined, size: number): Skeleton {
  const strokeColor = e.color ? PEN[e.color] : INK;
  return arrowFrom(path, {
    strokeColor,
    strokeStyle: e.dashed ? "dashed" : "solid",
    startArrowhead: e.arrow === "both" ? "arrow" : null,
    endArrowhead: e.arrow === "none" ? null : "arrow",
    start: { id: `n-${e.from}` },
    end: { id: `n-${e.to}` },
    ...(label ? { label: { text: label, fontSize: size, fontFamily: FONT.Excalifont, strokeColor } } : {}),
  });
}

/** Ordre des nœuds si le schéma est une simple suite d'étapes (au moins quatre, sans branche, boucle ni zone), sinon null. */
function chainOrder(d: Diagram): string[] | null {
  if (d.nodes.length < 4 || d.edges.length !== d.nodes.length - 1 || d.nodes.some((n) => n.group)) return null;
  const next = new Map<string, string>();
  const hasPrev = new Set<string>();
  for (const e of d.edges) {
    if (e.from === e.to || next.has(e.from) || hasPrev.has(e.to)) return null;
    next.set(e.from, e.to);
    hasPrev.add(e.to);
  }
  const order = [d.nodes.find((n) => !hasPrev.has(n.id))?.id];
  while (order.at(-1) && next.has(order.at(-1)!)) order.push(next.get(order.at(-1)!));
  return order.length === d.nodes.length && order.every(Boolean) ? (order as string[]) : null;
}

/**
 * Suite d'étapes en zigzag : autant d'étapes par ligne que la largeur le permet, la ligne suivante repart
 * en sens inverse sous la dernière étape. Renvoie les tracés des flèches, comme dagre.
 */
function zigzag(shapes: Shape[], byId: Map<string, Shape>, edges: DiagramEdge[], labels: ({ w: number; h: number } | null)[], order: string[], maxWidth: number) {
  const cellW = Math.max(...shapes.map((s) => s.w + 2 * ringOf(s)));
  const cellH = Math.max(...shapes.map((s) => s.h + 2 * ringOf(s)));
  const gapX = Math.max(60, ...labels.map((l) => (l ? l.w + 56 : 0)));
  const gapY = Math.max(60, ...labels.map((l) => (l ? l.h + 44 : 0)));
  const perRow = Math.max(2, Math.floor((maxWidth + gapX) / (cellW + gapX)));
  order.forEach((id, i) => {
    const row = Math.floor(i / perRow);
    const col = row % 2 === 0 ? i % perRow : perRow - 1 - (i % perRow);
    Object.assign(byId.get(id)!, { x: col * (cellW + gapX) + cellW / 2, y: row * (cellH + gapY) + cellH / 2 });
  });
  return (i: number) => {
    const [a, b] = [byId.get(edges[i].from)!, byId.get(edges[i].to)!];
    return { points: [{ x: a.x, y: a.y }, { x: b.x, y: b.y }], x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
}
