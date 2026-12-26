import { stripPhantomCalls } from "./speech.ts";

export interface ChatMessage {
  role: "user" | "prof";
  text: string;
  interrupted?: boolean;
  /** Vignette (data URL JPEG) de l'image jointe par l'élève. */
  image?: string;
}

export interface TranscriptState {
  messages: ChatMessage[];
  lastRole: ChatMessage["role"] | null;
  /** Interruption vocale reçue : le prochain message vocal de l'élève est marqué. */
  pendingInterrupt: boolean;
  /** Texte envoyé pendant que le prof parlait : l'interruption qui suit est déjà marquée. */
  expectInterrupt: boolean;
}

export type TranscriptAction =
  | { type: "chunk"; role: ChatMessage["role"]; text: string }
  | { type: "sent"; text: string; image?: string; whileSpeaking: boolean }
  /** L'élève corrige un de ses messages (souvent mal compris par le micro) : la suite de la conversation repart de là. */
  | { type: "edited"; index: number; text: string }
  | { type: "interrupted" }
  | { type: "turnEnd" }
  /** Rouvrir une séance enregistrée (liste vide : nouvelle séance). */
  | { type: "load"; messages: ChatMessage[] };

export const initialTranscript: TranscriptState = { messages: [], lastRole: null, pendingInterrupt: false, expectInterrupt: false };

const message = (role: ChatMessage["role"], text: string, interrupted: boolean): ChatMessage =>
  interrupted ? { role, text: text.trimStart(), interrupted } : { role, text: text.trimStart() };

/** Texte affiché : sans les appels d'outils que le prof réciterait à l'oral. */
const shown = (role: ChatMessage["role"], text: string) => (role === "prof" ? stripPhantomCalls(text) : text);

/** Construit la transcription affichée à partir des événements de la session. */
export function transcriptReducer(state: TranscriptState, action: TranscriptAction): TranscriptState {
  switch (action.type) {
    case "load":
      return { ...initialTranscript, messages: action.messages.map((m) => ({ ...m, text: shown(m.role, m.text) })) };
    case "chunk": {
      const { messages } = state;
      if (state.lastRole === action.role && messages.length > 0) {
        const last = messages[messages.length - 1];
        return { ...state, messages: [...messages.slice(0, -1), { ...last, text: shown(action.role, last.text + action.text) }] };
      }
      if (action.text.trim() === "") return state;
      const flag = action.role === "user" && state.pendingInterrupt;
      return {
        ...state,
        messages: [...messages, message(action.role, shown(action.role, action.text), flag)],
        lastRole: action.role,
        pendingInterrupt: flag ? false : state.pendingInterrupt,
      };
    }
    case "sent":
      return {
        messages: [...state.messages, action.image ? { ...message("user", action.text, action.whileSpeaking), image: action.image } : message("user", action.text, action.whileSpeaking)],
        lastRole: null,
        pendingInterrupt: false,
        expectInterrupt: action.whileSpeaking,
      };
    case "edited":
      return { ...initialTranscript, messages: [...state.messages.slice(0, action.index), { role: "user", text: action.text }] };
    case "interrupted":
      return state.expectInterrupt
        ? { ...state, lastRole: null, expectInterrupt: false }
        : { ...state, lastRole: null, pendingInterrupt: true };
    case "turnEnd":
      return { ...state, lastRole: null, expectInterrupt: false };
  }
}
