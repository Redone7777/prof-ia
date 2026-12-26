import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFileData, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { Animator, frameOf, localProgress, type AnimationMode } from "./animate.ts";
import { Layout, type BlockKind, type LayoutConfig, type LayoutState } from "./layout.ts";
import { renderCommand, renderHighlight, type BlockCommand, type RenderContext } from "./render.ts";
import { derivationRoot } from "./derivation.ts";
import { treeRoot } from "./tree.ts";
import type { BoardCommand, BoardItem, Box } from "./types.ts";
import { bounds, toVertical } from "./vertical.ts";
import { matchPrevious } from "./reuse.ts";

export type BoardApi = Pick<ExcalidrawImperativeAPI, "getSceneElements" | "updateScene" | "addFiles" | "scrollToContent" | "getFiles"> & {
  /** Taille visible du tableau ; sans elle, la bande garde sa largeur par défaut. */
  getAppState?: () => { width: number; height: number; zoom: { value: number } };
};

/** Largeur de la bande : celle de l'écran, entre ces bornes. */
const MIN_COLUMN = 760;
const MAX_COLUMN = 1600;

/** État complet du tableau, sérialisable en JSON (séances de révision). */
export interface BoardSnapshot {
  elements: unknown[];
  files: Record<string, unknown>;
  items: BoardItem[];
  part: number;
  layout: LayoutState;
}
type El = Record<string, any> & { id: string; version: number };
/** `cancelled` : abandonné par une interruption, rien n'a été dessiné. */
export type ApplyResult = { ok: true } | { ok: false; error: string; cancelled?: true };

export interface EngineDeps {
  api: BoardApi;
  convert: (skeletons: any[], opts?: { regenerateIds: boolean }) => any[];
  measure: RenderContext["measure"];
  layout?: Partial<LayoutConfig>;
  animate?: boolean;
  /** Image d'une partie du tableau (dessins de l'élève et ce qui les entoure), pour la montrer au prof. */
  exportImage?: (elements: unknown[], files: Record<string, unknown>) => Promise<Blob>;
}

/** Textes dans la colonne de gauche, schémas et code à leur droite quand ils y tiennent, titres en travers. */
function kindOf(cmd: BlockCommand): BlockKind {
  if (cmd.type === "write_text") return cmd.style === "title" ? "full" : "text";
  return cmd.type === "write_step" || cmd.type === "write_formula" ? "text" : "figure";
}

/** Noms des dessins de l'élève, au singulier et au pluriel. */
const DRAWING: Record<string, [string, string]> = {
  rectangle: ["rectangle", "rectangles"], ellipse: ["ellipse", "ellipses"], diamond: ["losange", "losanges"],
  arrow: ["flèche", "flèches"], line: ["trait", "traits"], freedraw: ["trait à main levée", "traits à main levée"], image: ["image", "images"],
};
/** Autour des dessins de l'élève, on montre aussi ce que le prof avait écrit, pour le contexte. */
const AROUND = 150;

const CANCEL = Symbol("annulé");
const CANCELLED: ApplyResult = { ok: false, error: "annulé (interruption)", cancelled: true };
const MARK_LABEL = { circle: "entouré", underline: "souligné", arrow: "pointé", marker: "surligné" } as const;
const boardId = (e: El): string | undefined => e.customData?.boardId;
/** Bloc auquel appartient un élément : un marquage `<id>-hl` (ou `<id>-hl3` pour la ligne 3 d'un code) suit sa cible. */
const ownerId = (b: string | undefined): string | undefined => b?.replace(/-hl\d*$/, "");
/** Écart entre un code et la note écrite à droite d'une de ses lignes (la flèche passe dedans). */
const LINE_NOTE_GAP = 48;
/** En dessous de cette place à droite du code, la note d'une ligne s'écrit sous le code. */
const LINE_NOTE_MIN_WIDTH = 140;
/** Id d'un élément d'un exercice précédent (archivé par new_section). */
const ARCHIVED = /^p\d+:/;
const clampMs = (ms: number) => Math.max(300, Math.min(2500, ms));

function summarize(cmd: BlockCommand): string {
  const cut = (s: string) => (s.length > 60 ? `${s.slice(0, 57)}…` : s);
  switch (cmd.type) {
    case "write_step": return cut(`étape ${cmd.number} : ${cmd.text}`);
    case "write_formula": return cut(`formule : ${cmd.latex}`);
    case "write_text": return cut(`${cmd.style === "keyword" ? "mot-clé" : cmd.style === "title" ? "titre" : "note"} : ${cmd.text}`);
    case "write_code": return `code ${cmd.language}`;
    case "write_derivation": return cut(`arbre : ${derivationRoot(cmd.nodes).judgment}`);
    case "draw_tree": return cut(`arbre syntaxique : ${treeRoot(cmd.nodes).label} (${cmd.nodes.length} nœuds)`);
    case "draw_sequence": return cut(`échanges : ${cmd.actors.map((a) => a.label).join(", ")} (${cmd.messages.length} messages)`);
    case "draw_diagram": return cut(`schéma : ${cmd.nodes.map((n) => n.label).join(", ")}`);
    case "draw_mockup": return cut(`maquette : ${cmd.title ?? cmd.widgets.find((w) => w.label)?.label ?? "écran"} (${cmd.widgets.length} éléments)`);
  }
}

/** Vitesse d'écriture d'une main au tableau : ~14 lettres/s, ~140 px/s de formule. */
const MS_PER_CHAR = 70;
const MS_PER_FORMULA_PX = 7;

export function animationFor(cmd: BlockCommand, elements: El[]): { mode: AnimationMode; ms: number } {
  const chars = elements.reduce((n, e) => n + (e.type === "text" ? String(e.originalText ?? e.text ?? "").length : 0), 0);
  if (cmd.type === "write_derivation") return { mode: "fade", ms: clampMs(250 * cmd.nodes.length) };
  if (cmd.type === "draw_tree") return { mode: "fade", ms: clampMs(120 * cmd.nodes.length) };
  if (cmd.type === "draw_diagram" || cmd.type === "draw_sequence" || cmd.type === "draw_mockup") return { mode: "fade", ms: clampMs(150 * elements.length) };
  const imagePx = elements.reduce((n, e) => n + (e.type === "image" ? Number(e.width) : 0), 0);
  return { mode: "write", ms: Math.max(500, Math.min(4000, MS_PER_CHAR * chars + MS_PER_FORMULA_PX * imagePx)) };
}

/** Au-delà de cette hauteur, la vue cadre le haut du bloc plutôt que son milieu. */
const FOCUS_HEIGHT = 500;
/** Place prise par la barre d'outils d'Excalidraw et les marges autour de la bande. */
const VIEW_MARGIN_Y = 160;
const VIEW_MARGIN_X = 20;

/** Exécute les commandes de dessin sur Excalidraw : rendu, placement, animation, registre. */
export class BoardEngine {
  private deps: EngineDeps;
  private layout: Layout;
  private animator: Animator;
  private registry = new Map<string, BoardItem>();
  private part = 0;
  private listeners = new Set<(items: BoardItem[]) => void>();
  private chain: Promise<unknown> = Promise.resolve();
  private epoch = 0;
  private backlog = 0;

  constructor(deps: EngineDeps) {
    this.deps = deps;
    this.layout = new Layout(deps.layout);
    this.animator = new Animator(deps.api);
  }

  /** Ce que l'élève a dessiné ou écrit lui-même (tout ce que le prof n'a pas dessiné). */
  private student(): El[] {
    return this.scene().filter((e) => !e.isDeleted && !boardId(e));
  }

  /** Résumé pour le prof : les textes de l'élève, puis ses dessins comptés par sorte. */
  studentNotes(): string[] {
    const els = this.student();
    const texts = els.filter((e) => e.type === "text" && String(e.text ?? "").trim()).map((e) => `texte : ${String(e.text).trim().slice(0, 200)}`);
    const counts = new Map<string, number>();
    for (const e of els) if (DRAWING[e.type]) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
    const drawings = [...counts].map(([type, n]) => `${n} ${DRAWING[type][n > 1 ? 1 : 0]}`);
    return drawings.length ? [...texts, `dessins : ${drawings.join(", ")}`] : texts;
  }

  /** Change dès que l'élève ajoute, modifie ou efface un dessin. */
  studentVersion(): string {
    return this.student().map((e) => `${e.id}:${e.version}`).join(",");
  }

  /** Image des dessins de l'élève et de ce qui les entoure, ou null s'il n'a rien dessiné. */
  async studentImage(): Promise<Blob | null> {
    const mine = this.student();
    if (mine.length === 0 || !this.deps.exportImage) return null;
    const b = bounds(mine);
    const near = (e: El) => {
      const o = bounds([e]);
      return o.x < b.x + b.width + AROUND && b.x - AROUND < o.x + o.width && o.y < b.y + b.height + AROUND && b.y - AROUND < o.y + o.height;
    };
    return this.deps.exportImage(this.scene().filter((e) => !e.isDeleted && (!boardId(e) || near(e))), { ...this.deps.api.getFiles() });
  }

  /** Bas des dessins de l'élève : le prof écrit dessous. */
  private studentFloor(): number | undefined {
    const mine = this.student();
    if (mine.length === 0) return undefined;
    const b = bounds(mine);
    return b.y + b.height;
  }

  items(): BoardItem[] {
    return [...this.registry.values()].map((i) => ({ ...i, box: { ...i.box } }));
  }

  onChange(cb: (items: BoardItem[]) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  finishAnimations(): void {
    this.animator.finishAll();
  }

  /** Commandes reçues pas encore terminées (en cours comprise). */
  get pending(): number {
    return this.backlog;
  }

  /** Interruption : termine l'animation en cours et abandonne toutes les commandes pas encore dessinées. */
  cancelPending(): void {
    this.epoch++;
    this.animator.finishAll();
  }

  /** Les commandes s'exécutent une par une, dans l'ordre d'appel. */
  apply(cmd: BoardCommand): Promise<ApplyResult> {
    const epoch = this.epoch;
    this.backlog++;
    const run = this.chain
      .then(() => (epoch === this.epoch ? this.run(cmd, epoch) : CANCELLED))
      .finally(() => this.backlog--);
    this.chain = run.catch(() => undefined);
    return run;
  }

  private async run(cmd: BoardCommand, epoch: number): Promise<ApplyResult> {
    try {
      if (cmd.type === "new_section") this.newSection();
      else if (cmd.type === "highlight") return await this.highlight(cmd, epoch);
      else await this.block(cmd, cmd.id, epoch);
      return { ok: true };
    } catch (err) {
      if (err === CANCEL) return CANCELLED;
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    } finally {
      this.emit();
    }
  }

  private async block(cmd: BlockCommand, id: string, epoch: number, after?: string): Promise<Box> {
    const view = this.view();
    const rendered = await renderCommand(cmd, {
      measure: this.deps.measure,
      columnWidth: this.layout.cfg.columnWidth,
      viewHeight: view?.height,
    });
    this.check(epoch);
    const converted = this.deps.convert(rendered.elements, { regenerateIds: true }) as El[];
    if (converted.length === 0) throw new Error(`rien à dessiner pour ${id}`);
    const local = bounds(converted);
    const size = { width: local.width, height: local.height };
    const { box, moved } = after ? this.layout.insertAfter(after, id, size) : this.layout.place(id, size, { floor: this.studentFloor(), kind: kindOf(cmd) });
    const dx = box.x - local.x;
    const dy = box.y - local.y;
    const placed = converted.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy, customData: { ...e.customData, boardId: id } }) as El);
    // Bloc réécrit (un schéma qui grandit) : ce qui y était déjà garde son tracé et ne se redessine pas, seul le nouveau s'anime.
    const previous = matchPrevious(this.scene().filter((e) => boardId(e) === id), placed);
    const fresh = placed.map((e) => { const old = previous.get(e.id); return old && "seed" in old ? ({ ...e, seed: old.seed } as El) : e; });
    const still = new Set(previous.keys());

    const shifts = new Map<string, number>();
    for (const [mid, mbox] of Object.entries(moved)) {
      const item = this.registry.get(mid);
      if (item) {
        shifts.set(mid, mbox.y - item.box.y);
        item.box = mbox;
      }
    }
    const kept = this.scene()
      .filter((e) => ownerId(boardId(e)) !== id)
      .map((e) => {
        const owner = ownerId(boardId(e));
        const shift = owner ? shifts.get(owner) : undefined;
        return shift ? ({ ...e, y: e.y + shift, version: e.version + 1 } as El) : e;
      });

    const lines = rendered.lines?.map((l) => ({ ...l, x: l.x - local.x, y: l.y - local.y }));
    this.registry.set(id, { id, kind: cmd.type, summary: summarize(cmd), box, ...(lines ? { lines } : {}) });
    await this.draw(kept, fresh, rendered.files, animationFor(cmd, fresh.filter((e) => !still.has(e.id))), box, [], still);
    return box;
  }

  private async highlight(cmd: Extract<BoardCommand, { type: "highlight" }>, epoch: number): Promise<ApplyResult> {
    const target = this.registry.get(cmd.targetId);
    if (!target) return { ok: false, error: `élément inconnu : ${cmd.targetId}` };
    if (cmd.line !== undefined) return this.highlightLine(cmd, target, cmd.line, epoch);
    const hlId = `${cmd.targetId}-hl`;
    const tag = (els: ExcalidrawElement[]) => (els as El[]).map((e) => ({ ...e, customData: { boardId: hlId } }) as El);
    const scene = this.scene().filter((e) => boardId(e) !== hlId);
    const marks = tag(this.deps.convert(renderHighlight(cmd.kind, target.box, cmd.color), { regenerateIds: true }));
    if (cmd.kind === "marker") {
      // Surligneur derrière la cible : ses éléments repassent par-dessus le fluo.
      const own = scene.filter((e) => boardId(e) === cmd.targetId);
      await this.draw(scene.filter((e) => boardId(e) !== cmd.targetId), marks, [], { mode: "fade", ms: 500 }, target.box, own);
    } else {
      await this.draw(scene, marks, [], { mode: "grow", ms: 600 }, target.box);
    }
    target.summary = `${target.summary.replace(/ · (entouré|souligné|pointé|surligné)$/, "")} · ${MARK_LABEL[cmd.kind]}`;
    if (cmd.note) {
      this.check(epoch);
      await this.block({ type: "write_text", id: `${cmd.targetId}-note`, text: cmd.note, style: "note", ...(cmd.color && cmd.kind !== "marker" ? { color: cmd.color } : {}) }, `${cmd.targetId}-note`, epoch, cmd.targetId);
    }
    return { ok: true };
  }

  /** Surligne une ligne d'un code et écrit sa note juste à droite, à sa hauteur : les mots-clés restent à côté du code. */
  private async highlightLine(cmd: Extract<BoardCommand, { type: "highlight" }>, target: BoardItem, line: number, epoch: number): Promise<ApplyResult> {
    if (!target.lines) return { ok: false, error: `« line » ne sert que pour un bloc de code, pas pour ${cmd.targetId}` };
    const at = target.lines[line - 1];
    if (!at) return { ok: false, error: `ligne ${line} inexistante : ${cmd.targetId} a ${target.lines.length} lignes` };
    const hlId = `${cmd.targetId}-hl${line}`;
    const lineBox = { x: target.box.x + at.x, y: target.box.y + at.y, width: at.width, height: at.height };
    const tag = (els: El[]) => els.map((e) => ({ ...e, customData: { boardId: hlId } }) as El);
    const marks = tag(this.deps.convert(renderHighlight(cmd.kind, lineBox, cmd.color), { regenerateIds: true }) as El[]);
    this.view();
    const noteX = target.box.x + target.box.width + LINE_NOTE_GAP;
    const room = this.layout.cfg.originX + this.layout.cfg.columnWidth - noteX;
    const beside = cmd.note && room >= LINE_NOTE_MIN_WIDTH ? await this.lineNote(cmd, lineBox, noteX, room) : [];
    this.check(epoch);
    const scene = this.scene().filter((e) => boardId(e) !== hlId);
    const fresh = [...marks, ...tag(beside)];
    if (cmd.kind === "marker") {
      // Le fond du code est opaque : le fluo des lignes se glisse entre ce fond et le texte du code.
      const isLine = (e: El) => boardId(e) !== cmd.targetId && ownerId(boardId(e)) === cmd.targetId && /-hl\d+$/.test(boardId(e)!);
      const own = scene.filter((e) => boardId(e) === cmd.targetId);
      const others = scene.filter((e) => boardId(e) !== cmd.targetId && !isLine(e));
      const back = [...others, ...own.filter((e) => e.type === "rectangle"), ...scene.filter(isLine)];
      await this.draw(back, fresh, [], { mode: "fade", ms: 500 }, target.box, own.filter((e) => e.type !== "rectangle"));
    } else {
      await this.draw(scene, fresh, [], { mode: "grow", ms: 600 }, target.box);
    }
    target.summary = `${target.summary} · ligne ${line}${cmd.note ? ` : ${cmd.note}` : ` ${MARK_LABEL[cmd.kind]}`}`;
    // Pas la place à droite (code déjà dans la colonne de droite) : la note passe sous le code, comme une note ordinaire.
    if (cmd.note && beside.length === 0) {
      await this.block({ type: "write_text", id: `${hlId}-note`, text: `ligne ${line} : ${cmd.note}`, style: "note", ...(cmd.color && cmd.kind !== "marker" ? { color: cmd.color } : {}) }, `${hlId}-note`, epoch, cmd.targetId);
    }
    return { ok: true };
  }

  /** Note d'une ligne de code, centrée sur cette ligne, avec une petite flèche vers le code. */
  private async lineNote(cmd: Extract<BoardCommand, { type: "highlight" }>, lineBox: Box, x: number, room: number): Promise<El[]> {
    const color = cmd.color && cmd.kind !== "marker" ? { color: cmd.color } : {};
    const rendered = await renderCommand({ type: "write_text", id: "note", text: cmd.note!, style: "note", ...color }, { measure: this.deps.measure, columnWidth: room });
    const note = this.deps.convert(rendered.elements, { regenerateIds: true }) as El[];
    const local = bounds(note);
    const cy = lineBox.y + lineBox.height / 2;
    const dx = x - local.x;
    const dy = cy - local.height / 2 - local.y;
    const ink = (note.find((e) => e.type === "text") as { strokeColor?: string } | undefined)?.strokeColor ?? "#1e1e1e";
    const arrow = this.deps.convert([{ type: "arrow", x: x - 8, y: cy, points: [[0, 0], [-(LINE_NOTE_GAP - 16), 0]], endArrowhead: "arrow", strokeColor: ink, strokeWidth: 2 } as never], { regenerateIds: true }) as El[];
    return [...note.map((e) => ({ ...e, x: e.x + dx, y: e.y + dy }) as El), ...arrow];
  }

  /** `still` : éléments déjà au tableau avant une réécriture, affichés tels quels sans animation. */
  private async draw(kept: El[], fresh: El[], files: BinaryFileData[], anim: { mode: AnimationMode; ms: number }, box: Box, above: El[] = [], still: ReadonlySet<string> = new Set()) {
    if (files.length > 0) this.deps.api.addFiles(files);
    const moving = fresh.filter((e) => !still.has(e.id));
    const animate = this.deps.animate !== false && moving.length > 0;
    const initial = animate ? fresh.map((e) => (still.has(e.id) ? e : frameOf(e, anim.mode, localProgress(0, moving.indexOf(e), moving.length)))) : fresh;
    this.deps.api.updateScene({ elements: [...kept, ...initial, ...above] as unknown as ExcalidrawElement[], captureUpdate: "NEVER" as any });
    this.focus(box, true);
    if (animate) await this.animator.play(moving, anim.mode, anim.ms);
  }

  /** Amène la vue sur un bloc. On cadre toute la largeur de la bande : la vue descend sans bouger de gauche à droite. */
  private focus(box: Box, animate: boolean) {
    const { originX, columnWidth } = this.layout.cfg;
    const area = { id: "vue", type: "rectangle", x: originX, y: box.y, width: columnWidth, height: Math.min(box.height, FOCUS_HEIGHT), angle: 0, version: 1, isDeleted: false };
    this.deps.api.scrollToContent([area] as unknown as ExcalidrawElement[], { animate, fitToContent: false });
  }

  /** Taille visible du tableau ; la bande s'élargit avec l'écran (pour les blocs suivants). */
  private view(): { width: number; height: number } | null {
    const st = this.deps.api.getAppState?.();
    if (!st || !st.width) return null;
    const zoom = st.zoom?.value || 1;
    const view = { width: st.width / zoom, height: st.height / zoom - VIEW_MARGIN_Y };
    this.layout.cfg.columnWidth = Math.round(Math.min(MAX_COLUMN, Math.max(MIN_COLUMN, view.width - 2 * this.layout.cfg.originX - VIEW_MARGIN_X)));
    return view;
  }

  private check(epoch: number) {
    if (epoch !== this.epoch) throw CANCEL;
  }

  private scene(): El[] {
    return [...this.deps.api.getSceneElements()] as unknown as El[];
  }

  /** Éléments visibles, avec leur version : change dès que le prof ou l'élève dessine, déplace ou efface. */
  versions(): { id: string; version: number }[] {
    return this.scene().filter((e) => !e.isDeleted).map((e) => ({ id: e.id, version: e.version }));
  }

  snapshot(): BoardSnapshot {
    this.animator.finishAll();
    return {
      elements: this.scene().filter((e) => !e.isDeleted),
      files: { ...this.deps.api.getFiles() },
      items: this.items(),
      part: this.part,
      layout: this.layout.snapshot(),
    };
  }

  /** Remplace tout le tableau par un état enregistré (remis en bande verticale si besoin) ; les dessins en attente sont abandonnés. */
  restore(saved: BoardSnapshot): void {
    const snap = toVertical(saved);
    this.cancelPending();
    this.registry = new Map(snap.items.map((i) => [i.id, { ...i, box: { ...i.box } }]));
    this.part = snap.part;
    this.layout.restore(snap.layout);
    const files = Object.values(snap.files) as BinaryFileData[];
    if (files.length > 0) this.deps.api.addFiles(files);
    this.deps.api.updateScene({ elements: snap.elements as ExcalidrawElement[], captureUpdate: "NEVER" as any });
    const last = snap.layout.boxes[snap.layout.order[snap.layout.order.length - 1]];
    if (last) this.focus(last, false);
    this.emit();
  }

  /** Nouvelle séance : tableau vierge. */
  reset(): void {
    this.restore({ elements: [], files: {}, items: [], part: 0, layout: { order: [], boxes: {} } });
  }

  /**
   * Nouvel exercice : rien n'est effacé. Les éléments en cours sont archivés sous p<n>:<id>
   * (toujours désignables), et la suite s'écrit plus bas.
   */
  private newSection() {
    const current = [...this.registry.keys()].filter((id) => !ARCHIVED.test(id));
    if (current.length === 0) return;
    this.animator.finishAll();
    this.part++;
    const names = new Map(current.map((id) => [id, `p${this.part}:${id}`]));
    this.registry = new Map([...this.registry].map(([id, item]) => {
      const to = names.get(id) ?? id;
      return [to, { ...item, id: to }];
    }));
    const renamed = this.scene().map((e) => {
      const b = boardId(e);
      const base = ownerId(b);
      const to = base && names.get(base);
      return to ? ({ ...e, version: e.version + 1, customData: { ...e.customData, boardId: `${to}${b!.slice(base.length)}` } } as El) : e;
    });
    this.deps.api.updateScene({ elements: renamed as unknown as ExcalidrawElement[], captureUpdate: "NEVER" as any });
    this.layout.rename(names);
    this.layout.newSection();
  }

  private emit() {
    const items = this.items();
    for (const cb of this.listeners) cb(items);
  }
}
