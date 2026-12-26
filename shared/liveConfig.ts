import { Modality, ThinkingLevel, type LiveConnectConfig } from "@google/genai";
import { VOICE_PROMPT } from "./prompt.ts";

/** La voix. En gratuit, gemini-4-live est illimité alors que gemini-live-1 a 20 requêtes par jour (20/12/2026). */
export const LIVE_MODEL = "gemini-4-live";

export function buildLiveConfig(): LiveConnectConfig {
  return {
    responseModalities: [Modality.AUDIO],
    systemInstruction: VOICE_PROMPT,
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
    speechConfig: { languageCode: "fr-FR" },
    // Sans fenêtre glissante, Gemini coupe une session audio au bout de 15 min.
    contextWindowCompression: { slidingWindow: {} },
  };
}
