import type { BoardApi } from "./BoardEngine.ts";

/** write : écrit comme à la main (texte lettre par lettre, formule de gauche à droite). */
export type AnimationMode = "write" | "fade" | "grow";
type El = Record<string, any> & { id: string; version: number };

interface Running {
  finals: Map<string, El>;
  order: string[];
  mode: AnimationMode;
  start: number;
  duration: number;
  resolve: () => void;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
let versionBump = 1;

/** Image d'animation d'un élément à l'avancement p (0 → 1). */
export function frameOf(final: El, mode: AnimationMode, p: number): El {
  const out: El = { ...final, version: final.version + versionBump++, versionNonce: Math.floor(Math.random() * 2 ** 31) };
  if (p >= 1) return out;
  if (mode === "write" && final.type === "image" && final.customData?.natural) {
    const [nw, nh] = final.customData.natural as [number, number];
    const q = Math.max(0.01, p);
    out.width = final.width * q;
    out.crop = { x: 0, y: 0, width: nw * q, height: nh, naturalWidth: nw, naturalHeight: nh };
    return out;
  }
  if (mode === "write" && final.type === "text") {
    const full: string = final.originalText ?? final.text;
    const chars = Math.round(full.length * p);
    out.text = final.text.slice(0, chars);
    out.originalText = full.slice(0, chars);
    return out;
  }
  if (mode === "grow" && final.points) {
    out.points = final.points.map(([x, y]: number[]) => [x * p, y * p]);
    out.width = final.width * p;
    out.height = final.height * p;
    return out;
  }
  if (mode === "grow" && (final.type === "ellipse" || final.type === "rectangle")) {
    const s = Math.max(0.05, p);
    out.width = final.width * s;
    out.height = final.height * s;
    out.x = final.x + (final.width - out.width) / 2;
    out.y = final.y + (final.height - out.height) / 2;
    return out;
  }
  out.opacity = Math.round(final.opacity * p);
  return out;
}

/** Avancement local de l'élément i sur n quand ils apparaissent l'un après l'autre. */
export const localProgress = (p: number, i: number, n: number) => (n <= 1 ? clamp01(p) : clamp01(p * n - i));

const raf: (cb: (t: number) => void) => void =
  globalThis.requestAnimationFrame?.bind(globalThis) ?? ((cb) => setTimeout(() => cb(performance.now()), 16));

/** Anime l'apparition des éléments du tableau, image par image, hors historique d'annulation. */
export class Animator {
  private running = new Set<Running>();
  private api: BoardApi;

  constructor(api: BoardApi) {
    this.api = api;
  }

  /** Les éléments doivent déjà être dans la scène, dans leur état initial (frameOf p = 0). */
  play(finals: El[], mode: AnimationMode, durationMs: number): Promise<void> {
    return new Promise((resolve) => {
      const run: Running = {
        finals: new Map(finals.map((e) => [e.id, e])),
        order: finals.map((e) => e.id),
        mode,
        start: performance.now(),
        duration: durationMs,
        resolve,
      };
      this.running.add(run);
      const step = (now: number) => {
        if (!this.running.has(run)) return;
        const p = clamp01((now - run.start) / run.duration);
        this.render(run, p);
        if (p >= 1) this.end(run);
        else raf(step);
      };
      raf(step);
    });
  }

  finishAll(): void {
    for (const run of [...this.running]) {
      this.render(run, 1);
      this.end(run);
    }
  }

  private end(run: Running) {
    this.running.delete(run);
    run.resolve();
  }

  private render(run: Running, p: number) {
    const n = run.order.length;
    const elements = this.api.getSceneElements().map((e) => {
      const final = run.finals.get(e.id);
      return final ? frameOf(final, run.mode, localProgress(p, run.order.indexOf(e.id), n)) : e;
    });
    this.api.updateScene({ elements: elements as any, captureUpdate: "NEVER" as any });
  }
}
