import { BeatScanner, type Beat, type LessonRequest } from "../../shared/lesson.ts";

/** Demande une leçon au cerveau ; `onBeat` reçoit chaque temps dès qu'il est prêt. Renvoie leur nombre. */
export async function fetchLesson(req: LessonRequest, signal: AbortSignal, onBeat: (beat: Beat) => void): Promise<number> {
  const res = await fetch("/api/lesson", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req), signal });
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Leçon indisponible (HTTP ${res.status})`);
  }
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
