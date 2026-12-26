import type { ChatMessage } from "./transcript.ts";

/** Taille maximale de la conversation redonnée au cerveau. */
const MAX_HISTORY_CHARS = 6000;

/**
 * Question pour le cerveau : la conversation à part (une session Claude s'en souvient déjà, Gemini non),
 * puis le tableau, la suite coupée, les dessins de l'élève et la question.
 */
export function buildLessonPrompt({ question, messages, board, remaining, hasImage, student = [], hasBoardImage = false, corrected }: {
  question: string;
  messages: ChatMessage[];
  board: string[];
  /** Phrases prévues par la réponse précédente mais coupées par l'élève. */
  remaining: string[];
  hasImage: boolean;
  /** Ce que l'élève a écrit ou dessiné lui-même au tableau. */
  student?: string[];
  /** L'image du tableau autour de ses dessins est jointe. */
  hasBoardImage?: boolean;
  /** Ancienne version du message que l'élève vient de corriger. */
  corrected?: string;
}): { history: string; prompt: string } {
  const lines: string[] = [];
  let size = 0;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    const line = `${m.role === "user" ? "Élève" : "Prof"} : ${m.image ? `(photo envoyée) ${m.text}`.trim() : m.text}`;
    if (size + line.length > MAX_HISTORY_CHARS) break;
    lines.unshift(line);
    size += line.length;
  }
  const prompt = [
    board.length ? `Éléments au tableau (id : contenu) :\n${board.join("\n")}` : "Le tableau est vide.",
    remaining.length ? `L'élève t'a coupé. Suite prévue, pas encore dite :\n${remaining.join("\n")}` : "",
    student.length ? `L'élève a écrit ou dessiné au tableau lui-même (ce n'est pas toi) :\n${student.join("\n")}${hasBoardImage ? "\nL'image du tableau jointe montre ses dessins et ce qu'il y a autour : regarde-les et tiens-en compte, corrige précisément ce qui est faux." : ""}` : "",
    hasImage && hasBoardImage ? "Images jointes : d'abord la dernière photo envoyée par l'élève, puis le tableau." : hasImage ? "L'image jointe est la dernière envoyée par l'élève." : "",
    // Une session Claude se souvient encore de l'ancienne version : il faut lui dire de l'oublier.
    corrected ? `L'élève a corrigé son message « ${corrected} » (souvent, le micro l'avait mal compris). Ne tiens plus compte de cette version ni de ce qui l'a suivi : réponds à sa version corrigée, ci-dessous.` : "",
    "Si tu expliques quelque chose, montre-le au tableau pendant que tu parles, avec de nouveaux éléments, même si un schéma ou une étape y est déjà.",
    `Demande de l'élève, à laquelle tu réponds maintenant : ${question}`,
  ].filter(Boolean).join("\n\n");
  return { history: lines.length ? `Conversation jusqu'ici :\n${lines.join("\n")}` : "", prompt };
}
