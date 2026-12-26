import type { KeyFailure, KeyInfo } from "../../shared/keys.ts";
import type { ClaudeInfo, ClaudeModelChoice } from "./claude.ts";

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  return body as T;
}

export const listKeys = () => call<KeyInfo[]>("/api/keys");
export const addKey = (key: string) => call<KeyInfo[]>("/api/keys", { method: "POST", body: JSON.stringify({ key }) });
export const removeKey = (id: string) => call<KeyInfo[]>(`/api/keys/${encodeURIComponent(id)}`, { method: "DELETE" });

/** Émis quand l'état des clés change sans passer par le panneau (bascule automatique). */
export const KEYS_CHANGED = "prof-ia:keys-changed";

/** Signale une clé épuisée ou refusée ; renvoie s'il reste une autre clé utilisable. */
export async function reportKeyFailure(id: string, failure: KeyFailure): Promise<boolean> {
  const r = await call<{ next: boolean }>(`/api/keys/${encodeURIComponent(id)}/failed`, { method: "POST", body: JSON.stringify({ failure }) });
  window.dispatchEvent(new Event(KEYS_CHANGED));
  return r.next;
}

/** État de Claude Code ; `check` : le serveur revérifie tout de suite (menu ouvert). */
export const getClaude = (check = false) => call<ClaudeInfo>(`/api/claude${check ? "?check=1" : ""}`);
export const setClaudeModel = (model: ClaudeModelChoice) => call<{ model: ClaudeModelChoice }>("/api/claude", { method: "POST", body: JSON.stringify({ model }) });
