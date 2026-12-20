import type { ChatMessage } from "./transcript.ts";

/** Taille maximale de l'historique renvoyé à une nouvelle session. */
const MAX_HISTORY_CHARS = 6000;

/**
 * Contexte envoyé à une nouvelle session (après coupure ou reconnexion) : Gemini Live
 * ne garde rien d'une session à l'autre, on lui redonne la conversation et le tableau.
 */
export function buildResumeContext(messages: ChatMessage[], board: string[]): string | null {
  if (messages.length === 0 && board.length === 0) return null;
  const lines: string[] = [];
  let size = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const line = `${messages[i].role === "user" ? "Élève" : "Prof"} : ${messages[i].image ? ("(photo envoyée) " + messages[i].text).trim() : messages[i].text}`;
    if (size + line.length > MAX_HISTORY_CHARS) break;
    lines.unshift(line);
    size += line.length;
  }
  return [
    "[Reprise de la séance après une coupure de connexion. Ne réponds pas à ce message : attends la prochaine question de l'élève.]",
    "",
    lines.length ? `Conversation jusqu'ici${lines.length < messages.length ? " (derniers échanges)" : ""} :\n${lines.join("\n")}` : "",
    "",
    board.length
      ? `Le tableau est toujours affiché, on n'efface rien. Éléments présents :\n${board.join("\n")}\nContinue à la suite ; pour un nouvel exercice, appelle new_section.`
      : "Le tableau est vide.",
  ].join("\n").replace(/\n{3,}/g, "\n\n");
}
