import { Modality, ThinkingLevel, type LiveConnectConfig } from "@google/genai";
import { SYSTEM_PROMPT } from "./prompt.ts";
import { TOOL_DECLARATIONS } from "./tools.ts";

export const LIVE_MODEL = "gemini-live-1";

/**
 * Réflexion du prof avant de répondre. MEDIUM essayé le 20/12/2026 : 4,7 s de latence, « hmm… un instant… »
 * à l'oral et aucun appel d'outil. Dès LOW, Gemini interdit aussi `scheduling` dans les réponses d'outils.
 */
export const THINKING_LEVEL = ThinkingLevel.MINIMAL;

export function buildLiveConfig(): LiveConnectConfig {
  return {
    responseModalities: [Modality.AUDIO],
    systemInstruction: SYSTEM_PROMPT,
    tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    thinkingConfig: { thinkingLevel: THINKING_LEVEL },
    speechConfig: { languageCode: "fr-FR" },
  };
}
