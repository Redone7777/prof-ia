import type { ChatMessage } from "../tutor/transcript.ts";
import type { Seance, SeanceInfo } from "../../shared/seance.ts";
import type { BoardItem } from "../board/types.ts";

const TITLE_MAX = 60;

/** Titre d'une séance : la première question écrite de l'élève, sinon le premier titre du tableau. */
export function seanceTitle(messages: ChatMessage[], items: BoardItem[] = []): string {
  const question = messages.find((m) => m.role === "user" && m.text.trim() !== "" && !m.text.trim().startsWith("("))?.text.trim();
  const boardTitle = items.find((i) => i.summary.startsWith("titre : "))?.summary.slice("titre : ".length);
  const title = question || boardTitle;
  if (!title) return "Nouvelle séance";
  return title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1)}…` : title;
}

export function newSeanceId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function listSeances(): Promise<SeanceInfo[]> {
  const res = await fetch("/api/seances");
  if (!res.ok) throw new Error(`séances indisponibles (HTTP ${res.status})`);
  return res.json();
}

export async function loadSeance(id: string): Promise<Seance> {
  const res = await fetch(`/api/seances/${id}`);
  if (!res.ok) throw new Error(`séance introuvable (HTTP ${res.status})`);
  return res.json();
}

export async function saveSeance(seance: Seance): Promise<void> {
  const res = await fetch(`/api/seances/${seance.id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(seance),
  });
  if (!res.ok) throw new Error(`séance non enregistrée (HTTP ${res.status})`);
}

export async function deleteSeance(id: string): Promise<void> {
  const res = await fetch(`/api/seances/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

/**
 * Faut-il enregistrer la séance ? Renvoie la nouvelle signature si oui, null sinon :
 * pas de séance vide, pas pendant que le prof écrit encore, pas si rien n'a changé.
 * `elements` : tout ce qui est au tableau, y compris ce que l'élève a dessiné lui-même.
 */
export function saveDecision(messages: ChatMessage[], items: BoardItem[], pendingDraws: number, lastSignature: string | null, elements: { id: string; version: number }[] = []): string | null {
  if (messages.length === 0 && items.length === 0 && elements.length === 0) return null;
  if (pendingDraws > 0) return null;
  const signature = JSON.stringify([messages, items.map((i) => [i.id, i.summary, i.box]), elements.map((e) => `${e.id}:${e.version}`)]);
  return signature === lastSignature ? null : signature;
}
