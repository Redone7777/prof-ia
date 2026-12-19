import { Modality, type LiveConnectConfig } from "@google/genai";
import { SYSTEM_PROMPT } from "./prompt.ts";
import { TOOL_DECLARATIONS } from "./tools.ts";

export const LIVE_MODEL = "gemini-live-1";

export function buildLiveConfig(): LiveConnectConfig {
  return {
    responseModalities: [Modality.AUDIO],
    systemInstruction: SYSTEM_PROMPT,
    tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    speechConfig: { languageCode: "fr-FR" },
  };
}
