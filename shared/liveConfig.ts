import { Modality, ThinkingLevel, type LiveConnectConfig } from "@google/genai";
import { SYSTEM_PROMPT } from "./prompt.ts";
import { TOOL_DECLARATIONS } from "./tools.ts";

export const LIVE_MODEL = "gemini-live-1";

/**
 * Réflexion du prof avant de répondre : MINIMAL (le plus rapide), LOW, MEDIUM ou HIGH.
 * Dès LOW, Gemini impose des outils NON_BLOCKING et interdit `scheduling` dans leurs réponses.
 */
export const THINKING_LEVEL = ThinkingLevel.MEDIUM;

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
