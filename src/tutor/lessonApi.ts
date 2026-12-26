import { BeatScanner, type Beat, type LessonRequest } from "../../shared/lesson.ts";

/** Nom montré à l'élève pour le cerveau qui a répondu (« claude » ou un modèle Gemini). */
export function brainLabel(name: string): string | null {
  if (!name) return null;
  return name === "claude" ? "Claude" : "Gemini";
}

/**
 * Demande une leçon au cerveau ; `onBeat` reçoit chaque temps dès qu'il est prêt, `onBrain` le cerveau qui répond.
 * Renvoie le nombre de temps.
 */
export async function fetchLesson(req: LessonRequest, signal: AbortSignal, onBeat: (beat: Beat) => void, onBrain?: (name: string) => void): Promise<number> {
  const res = await fetch("/api/lesson", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req), signal });
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Leçon indisponible (HTTP ${res.status})`);
  }
  onBrain?.(res.headers.get("X-Prof-Brain") ?? "");
  const scanner = new BeatScanner();
  const decoder = new TextDecoder();
  const reader = res.body.getReader();
  let count = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return count;
    for (const beat of scanner.push(decoder.decode(value, { stream: true }))) {
      count++;
      onBeat(beat);
    }
  }
}
