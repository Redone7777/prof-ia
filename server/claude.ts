import { spawn as spawnChild } from "node:child_process";
import { createHash } from "node:crypto";
import type { LessonRequest } from "../shared/lesson.ts";

/**
 * Claude Code comme cerveau principal, avec l'abonnement Claude de l'utilisateur. Une session reste ouverte
 * par séance : Claude se souvient de toute la séance (ses réponses, les photos, le tableau), et répond plus vite
 * qu'en relançant le programme à chaque question. Mesuré le 26/12/2026 avec Opus : premier mot à 1,2-2,8 s.
 */

/** Un programme Claude Code lancé, vu par lignes JSON. */
export interface ClaudeProcess {
  write(line: string): void;
  kill(): void;
  onLine(cb: (line: string) => void): void;
  onExit(cb: (code: number | null, stderr: string) => void): void;
}
export type Spawn = (args: string[], cwd: string) => ClaudeProcess;

/** Erreur de Claude ; `until` : heure (ms) où l'abonnement redevient disponible, si Claude l'a dite. */
export class ClaudeError extends Error {
  readonly until?: number;
  constructor(message: string, until?: number) {
    super(message);
    this.until = until;
  }
}

const MINUTE = 60_000;
/** Claude absent ou non connecté : on revérifie de temps en temps (l'utilisateur a pu se connecter entre-temps). */
const RECHECK_MS = 5 * MINUTE;
/** Une session sans question depuis ce délai est fermée : chaque programme ouvert garde de la mémoire. */
export const IDLE_MS = 30 * MINUTE;

interface SessionSpec { id: string; resume: boolean }

/** Modèles proposés à l'élève : Sonnet (le plus efficace) ou Haiku (le plus rapide). Jamais Opus : trop gourmand pour l'abonnement. */
export const CLAUDE_MODELS = ["sonnet", "haiku"] as const;
export type ClaudeModel = (typeof CLAUDE_MODELS)[number];
/** Effort toujours moyen : assez de réflexion pour un cours, sans faire attendre l'élève. */
export const CLAUDE_EFFORT = "medium";
export interface ClaudeAuth { loggedIn: boolean; plan?: string }

/**
 * Arguments de Claude Code. Sécurité : aucun outil (la question de l'élève ne doit jamais pouvoir lire un fichier
 * ou lancer une commande), ni réglages, ni hooks, ni serveurs MCP de l'utilisateur, ni commandes.
 */
export function claudeArgs({ systemPromptFile, model, effort, session }: { systemPromptFile: string; model: string; effort: string; session: SessionSpec }): string[] {
  return [
    "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--include-partial-messages", "--verbose",
    "--tools", "", "--setting-sources", "", "--strict-mcp-config", "--disable-slash-commands",
    "--system-prompt-file", systemPromptFile,
    // Sinon une séance rouverte garderait l'ancien prompt du prof, enregistré à sa première question.
    "--system-prompt-snapshot", "off",
    "--model", model, "--fallback-model", "sonnet", "--effort", effort,
    session.resume ? "--resume" : "--session-id", session.id,
  ];
}

/** Identifiant de session Claude (UUID) toujours le même pour une séance. */
export function seanceUuid(seance: string): string {
  const h = createHash("sha256").update(`prof-ia:${seance}`).digest("hex");
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** File de morceaux d'un tour : le lecteur attend le suivant. */
class Turn {
  private items: { text: string; thought: boolean }[] = [];
  private wake: () => void = () => {};
  finished = false;
  error: Error | null = null;
  /** Tour coupé par l'élève : on attend juste que Claude confirme la fin. */
  interrupted = false;
  readonly over: Promise<void>;
  private settle: () => void = () => {};
  constructor() {
    this.over = new Promise((r) => { this.settle = r; });
  }
  push(item: { text: string; thought: boolean }) {
    this.items.push(item);
    this.wake();
  }
  /** L'élève a coupé : le lecteur s'arrête tout de suite, le tour reste ouvert jusqu'à la fin confirmée par Claude. */
  interrupt() {
    this.interrupted = true;
    this.wake();
  }
  end(error: Error | null = null) {
    if (this.finished) return;
    this.finished = true;
    this.error = error;
    this.settle();
    this.wake();
  }
  async *read(): AsyncGenerator<{ text: string; thought: boolean }, void> {
    for (;;) {
      const item = this.items.shift();
      if (item) { yield item; continue; }
      if (this.interrupted) return;
      if (this.finished) { if (this.error) throw this.error; return; }
      await new Promise<void>((r) => { this.wake = r; });
    }
  }
}

interface Session {
  proc: ClaudeProcess;
  /** Claude a vu tous les échanges : pas besoin de lui redonner la conversation. */
  synced: boolean;
  turn: Turn | null;
  lastUsed: number;
  /** Heure de retour de l'abonnement annoncée par Claude, si la limite est atteinte. */
  until?: number;
  /** Le programme n'a encore rien dit : une sortie maintenant vient de son démarrage (session déjà existante…). */
  started: boolean;
  /** Dernière question envoyée, à renvoyer si la session doit être reprise. */
  pending?: string;
  model: ClaudeModel;
}

export interface ClaudeBrainOptions {
  spawn: Spawn;
  /** Dossier de travail, hors du projet : sinon Claude Code y chercherait un CLAUDE.md. */
  cwd: string;
  systemPromptFile: string;
  /** Connecté ? Avec l'abonnement si on le connaît (pro, max…). */
  checkAuth: () => Promise<boolean | ClaudeAuth>;
  model?: ClaudeModel;
  /** Prévenu quand l'élève change de modèle : le serveur l'enregistre pour la prochaine fois. */
  onModelChange?: (model: ClaudeModel) => void;
  /** Attente maximale de la fin d'un tour coupé avant de relancer la session. */
  stuckMs?: number;
}

export class ClaudeBrain {
  private sessions = new Map<string, Session>();
  /** Sessions déjà ouvertes une fois par ce serveur : après un arrêt, on les reprend. */
  private known = new Set<string>();
  private auth: { ok: boolean; at: number } | null = null;
  /** Abonnement Claude de l'utilisateur, affiché dans le menu Clés API. */
  plan?: string;

  /** Modèle des prochaines questions, choisi dans le menu Clés API. */
  model: ClaudeModel;

  private opts: ClaudeBrainOptions;
  constructor(opts: ClaudeBrainOptions) {
    this.opts = opts;
    this.model = opts.model ?? "sonnet";
  }

  setModel(model: ClaudeModel): void {
    if (!CLAUDE_MODELS.includes(model)) throw new Error(`modèle inconnu : ${String(model)} (sonnet ou haiku)`);
    this.model = model;
    this.opts.onModelChange?.(model);
  }

  /** `force` : revérifie tout de suite (l'utilisateur vient peut-être de se connecter). */
  async available(now = Date.now(), force = false): Promise<boolean> {
    if (!force && this.auth && (this.auth.ok || now - this.auth.at < RECHECK_MS)) return this.auth.ok;
    const auth = await this.opts.checkAuth().catch(() => false);
    const ok = typeof auth === "boolean" ? auth : auth.loggedIn;
    if (typeof auth !== "boolean") this.plan = auth.plan;
    this.auth = { ok, at: now };
    return ok;
  }

  /** Un autre cerveau a répondu à cette séance : Claude ne l'a pas vu, on lui redonnera la conversation. */
  desync(seance = "sans-séance"): void {
    const s = this.sessions.get(seance);
    if (s) s.synced = false;
  }

  closeIdle(now = Date.now()): void {
    for (const [key, s] of this.sessions) {
      if (!s.turn && now - s.lastUsed > IDLE_MS) {
        s.proc.kill();
        this.sessions.delete(key);
      }
    }
  }

  closeAll(): void {
    for (const s of this.sessions.values()) s.proc.kill();
    this.sessions.clear();
  }

  async *open(req: LessonRequest, signal: AbortSignal): AsyncGenerator<{ text: string; thought: boolean }, void> {
    const key = req.seance ?? "sans-séance";
    // La question précédente a pu être coupée : Claude doit d'abord finir ce tour-là. S'il ne le confirme pas,
    // on relance la session (reprise avec son contexte) plutôt que de faire attendre l'élève.
    for (let busy = this.sessions.get(key); busy?.turn; busy = this.sessions.get(key)) {
      const t = busy.turn;
      await Promise.race([t.over, new Promise((r) => setTimeout(r, this.opts.stuckMs ?? 3000))]);
      if (!t.finished) {
        this.sessions.delete(key);
        busy.turn = null;
        busy.proc.kill();
        t.end();
      }
    }
    if (signal.aborted) return;
    // Modèle changé depuis la dernière question : la session est reprise avec le nouveau, son contexte compris.
    const old = this.sessions.get(key);
    if (old && old.model !== this.model) {
      this.sessions.delete(key);
      old.proc.kill();
    }
    const s = this.session(key);
    if (old && old !== s) s.synced = old.synced;
    const turn = new Turn();
    s.turn = turn;
    s.lastUsed = Date.now();
    const text = !s.synced && req.history ? `${req.history}\n\n${req.prompt}` : req.prompt;
    const images = [req.image, req.board].filter((d): d is string => !!d)
      .map((data) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } }));
    const message = JSON.stringify({ type: "user", message: { role: "user", content: [...images, { type: "text", text }] } });
    s.pending = message;
    s.proc.write(message);
    const stop = () => {
      if (turn.finished || turn.interrupted) return;
      turn.interrupt();
      s.synced = false;
      s.proc.write(JSON.stringify({ type: "control_request", request_id: `stop-${Date.now()}`, request: { subtype: "interrupt" } }));
    };
    signal.addEventListener("abort", stop);
    try {
      for await (const item of turn.read()) {
        if (signal.aborted) return;
        yield item;
      }
      if (!turn.interrupted) s.synced = true;
    } finally {
      signal.removeEventListener("abort", stop);
      if (!turn.finished) stop();
    }
  }

  private session(key: string, resume = this.known.has(key)): Session {
    const existing = this.sessions.get(key);
    if (existing) return existing;
    const id = seanceUuid(key);
    this.known.add(key);
    const proc = this.opts.spawn(claudeArgs({
      systemPromptFile: this.opts.systemPromptFile,
      model: this.model,
      effort: CLAUDE_EFFORT,
      session: { id, resume },
    }), this.opts.cwd);
    const s: Session = { proc, synced: false, turn: null, lastUsed: Date.now(), started: false, model: this.model };
    this.sessions.set(key, s);
    proc.onLine((line) => this.onLine(s, line));
    proc.onExit((code, stderr) => {
      if (this.sessions.get(key) === s) this.sessions.delete(key);
      const turn = s.turn;
      // Séance rouverte : sa session Claude existe déjà, on la reprend et on lui renvoie la question.
      if (!s.started && !resume && /already in use/i.test(stderr) && turn && !turn.finished) {
        const again = this.session(key, true);
        again.turn = turn;
        again.lastUsed = s.lastUsed;
        if (s.pending) {
          again.pending = s.pending;
          again.proc.write(s.pending);
        }
        return;
      }
      turn?.end(new ClaudeError(`Claude Code s'est arrêté (code ${code}) : ${stderr.trim().slice(0, 200) || "sans message"}`, s.until));
      s.turn = null;
    });
    return s;
  }

  private onLine(s: Session, line: string): void {
    let m: any;
    try {
      m = JSON.parse(line);
    } catch {
      return;
    }
    s.started = true;
    const turn = s.turn;
    if (m.type === "rate_limit_event") {
      const info = m.rate_limit_info;
      if (info?.status === "rejected" && typeof info.resetsAt === "number") s.until = info.resetsAt * 1000;
      return;
    }
    if (!turn) return;
    if (m.type === "stream_event" && m.event?.type === "content_block_delta") {
      const d = m.event.delta;
      if (d?.type === "text_delta" && d.text) turn.push({ text: d.text, thought: false });
      else if (d?.type === "thinking_delta") turn.push({ text: "", thought: true });
      return;
    }
    if (m.type === "result") {
      s.turn = null;
      if (m.is_error && !turn.interrupted) {
        turn.end(new ClaudeError(`Claude : ${String(m.result ?? m.subtype ?? "erreur").slice(0, 200)}`, s.until));
      } else turn.end();
      s.until = undefined;
    }
  }
}

/** Lance le vrai programme `claude` (installé et connecté par l'utilisateur). */
export const spawnClaude: Spawn = (args, cwd) => {
  const child = spawnChild("claude", args, { cwd, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
  let buf = "";
  let stderr = "";
  let line: (l: string) => void = () => {};
  let exit: (code: number | null, stderr: string) => void = () => {};
  let exited = false;
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (d: string) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const l = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (l.trim()) line(l);
    }
  });
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (d: string) => { stderr = (stderr + d).slice(-2000); });
  const done = (code: number | null) => {
    if (exited) return;
    exited = true;
    exit(code, stderr);
  };
  child.on("error", (err) => { stderr += err.message; done(null); });
  child.on("exit", (code) => done(code));
  child.stdin.on("error", () => {}); // programme déjà fermé : l'erreur arrive par « exit »
  return {
    write: (l) => { if (!exited) child.stdin.write(`${l}\n`); },
    kill: () => { if (!exited) child.kill(); },
    onLine: (cb) => { line = cb; },
    onExit: (cb) => { exit = cb; },
  };
};

/** Claude Code est-il installé et connecté à un compte ? Et avec quel abonnement ? */
export function claudeLoggedIn(): Promise<ClaudeAuth> {
  return new Promise((resolve) => {
    const child = spawnChild("claude", ["auth", "status", "--json"], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
    let out = "";
    const timer = setTimeout(() => { child.kill(); resolve({ loggedIn: false }); }, 15_000);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (d: string) => { out += d; });
    child.on("error", () => { clearTimeout(timer); resolve({ loggedIn: false }); });
    child.on("exit", () => {
      clearTimeout(timer);
      try {
        // Seuls l'état et l'abonnement sortent d'ici : jamais l'adresse e-mail du compte.
        const s = JSON.parse(out) as { loggedIn?: unknown; subscriptionType?: unknown };
        resolve({ loggedIn: s.loggedIn === true, ...(typeof s.subscriptionType === "string" ? { plan: s.subscriptionType } : {}) });
      } catch {
        resolve({ loggedIn: false });
      }
    });
  });
}
