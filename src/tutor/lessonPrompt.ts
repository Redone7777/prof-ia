import type { ChatMessage } from "./transcript.ts";

/** Taille maximale de la conversation redonnée au cerveau. */
const MAX_HISTORY_CHARS = 6000;

/** Le cerveau ne garde rien d'une question à l'autre : on lui redonne la conversation et le tableau. */
export function buildLessonPrompt({ question, messages, board, remaining, said, hasImage }: {
  question: string;
  messages: ChatMessage[];
  board: string[];
  /** Phrases prévues par la réponse précédente mais coupées par l'élève. */
  remaining: string[];
  /** Phrase d'attente que l'élève vient d'entendre (vide si inconnue). */
  said: string;
  hasImage: boolean;
}): string {
  const lines: string[] = [];
  let size = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    const line = `${m.role === "user" ? "Élève" : "Prof"} : ${m.image ? `(photo envoyée) ${m.text}`.trim() : m.text}`;
    if (size + line.length > MAX_HISTORY_CHARS) break;
    lines.unshift(line);
    size += line.length;
  }
  return [
    lines.length ? `Conversation jusqu'ici :\n${lines.join("\n")}` : "",
    board.length ? `Éléments au tableau (id : contenu) :\n${board.join("\n")}` : "Le tableau est vide.",
    remaining.length ? `L'élève t'a coupé. Suite prévue, pas encore dite :\n${remaining.join("\n")}` : "",
    hasImage ? "L'image jointe est la dernière envoyée par l'élève." : "",
    said.trim() ? `Tu viens de lui dire : « ${said.trim()} » Ta première phrase en est la suite directe.` : "",
    `Demande de l'élève, à laquelle tu réponds maintenant : ${question}`,
  ].filter(Boolean).join("\n\n");
}
