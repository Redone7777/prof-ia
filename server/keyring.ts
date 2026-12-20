import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { KeyFailure, KeyInfo } from "../shared/keys.ts";

/** Une clé épuisée (quota, crédits) est réessayée au bout de ce délai. */
export const RETRY_AFTER_MS = 60 * 60 * 1000;

interface Entry {
  id: string;
  key: string;
  source: "env" | "app";
  failure?: KeyFailure;
  retryAt?: number;
}

/**
 * Trousseau de clés Gemini : celles des variables d'environnement, puis celles ajoutées
 * dans l'appli (enregistrées dans `file`). Donne la première clé utilisable et met de côté
 * celles qui échouent. Les clés ne sortent jamais du serveur, sauf leur fin (« …a1b2 »).
 */
export class KeyRing {
  private entries: Entry[] = [];
  private file: string;
  private envKeys: string[];

  constructor(file: string, envKeys: string[]) {
    this.file = file;
    this.envKeys = [...new Set(envKeys.map((k) => k.trim()).filter(Boolean))];
  }

  async load(): Promise<void> {
    let saved: { id: string; key: string }[] = [];
    try {
      saved = JSON.parse(await readFile(this.file, "utf8"));
    } catch {
      /* pas encore de fichier */
    }
    this.entries = [
      ...this.envKeys.map((key, i) => ({ id: `env-${i}`, key, source: "env" as const })),
      ...saved.filter((s) => !this.envKeys.includes(s.key)).map((s) => ({ id: s.id, key: s.key, source: "app" as const })),
    ];
  }

  list(now: number): KeyInfo[] {
    return this.entries.map((e) => {
      const failed = this.blocked(e, now);
      const info: KeyInfo = { id: e.id, hint: `…${e.key.slice(-4)}`, source: e.source, status: failed ? e.failure! : "ok" };
      if (failed && e.retryAt !== undefined) info.retryAt = e.retryAt;
      return info;
    });
  }

  /** Ajoute une clé (ou renvoie l'id de la même clé déjà présente). */
  async add(raw: string): Promise<string> {
    const key = raw.trim();
    if (key.length < 20 || /\s/.test(key)) throw new Error("clé invalide : colle la clé API complète");
    const existing = this.entries.find((e) => e.key === key);
    if (existing) return existing.id;
    const id = `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    this.entries.push({ id, key, source: "app" });
    await this.save();
    return id;
  }

  async remove(id: string): Promise<void> {
    const e = this.entries.find((x) => x.id === id);
    if (!e) return;
    if (e.source === "env") throw new Error("cette clé vient d'une variable d'environnement : retire-la de là");
    this.entries = this.entries.filter((x) => x.id !== id);
    await this.save();
  }

  /** Première clé utilisable, ou null si toutes sont épuisées ou refusées. */
  pick(now: number): { id: string; key: string } | null {
    const e = this.entries.find((x) => !this.blocked(x, now));
    return e ? { id: e.id, key: e.key } : null;
  }

  /** Toutes les clés utilisables, dans l'ordre. */
  usable(now: number): string[] {
    return this.entries.filter((e) => !this.blocked(e, now)).map((e) => e.key);
  }

  markFailed(id: string, failure: KeyFailure, now: number): void {
    const e = this.entries.find((x) => x.id === id);
    if (!e) return;
    e.failure = failure;
    e.retryAt = failure === "key" ? undefined : now + RETRY_AFTER_MS;
  }

  private blocked(e: Entry, now: number): boolean {
    if (!e.failure) return false;
    if (e.failure === "key") return true;
    if (now >= (e.retryAt ?? 0)) {
      e.failure = undefined;
      e.retryAt = undefined;
      return false;
    }
    return true;
  }

  private async save(): Promise<void> {
    const app = this.entries.filter((e) => e.source === "app").map(({ id, key }) => ({ id, key }));
    await mkdir(dirname(this.file), { recursive: true });
    await writeFile(`${this.file}.tmp`, JSON.stringify(app, null, 2), "utf8");
    await rename(`${this.file}.tmp`, this.file);
  }
}
