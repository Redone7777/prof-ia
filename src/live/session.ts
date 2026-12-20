import { FunctionResponseScheduling, GoogleGenAI, type LiveServerMessage, type Session } from "@google/genai";
import { buildLiveConfig } from "../../shared/liveConfig.ts";

export type LiveEvent =
  | { type: "audio"; data: string }
  | { type: "toolCall"; calls: { id: string; name: string; args: unknown }[] }
  | { type: "interrupted" }
  | { type: "inputTranscript"; text: string }
  | { type: "outputTranscript"; text: string }
  | { type: "turnComplete" }
  | { type: "closed"; reason: string; keyId?: string }
  | { type: "error"; message: string; keyId?: string };

/** Traduit un message du serveur Gemini Live en événements simples, dans l'ordre. */
export function mapServerMessage(msg: LiveServerMessage): LiveEvent[] {
  const events: LiveEvent[] = [];
  const sc = msg.serverContent;
  if (sc) {
    if (sc.interrupted) events.push({ type: "interrupted" });
    for (const part of sc.modelTurn?.parts ?? []) {
      if (part.inlineData?.data) events.push({ type: "audio", data: part.inlineData.data });
    }
    if (sc.inputTranscription?.text) events.push({ type: "inputTranscript", text: sc.inputTranscription.text });
    if (sc.outputTranscription?.text) events.push({ type: "outputTranscript", text: sc.outputTranscription.text });
    if (sc.turnComplete) events.push({ type: "turnComplete" });
  }
  if (msg.toolCall?.functionCalls?.length) {
    events.push({
      type: "toolCall",
      calls: msg.toolCall.functionCalls.map((fc) => ({ id: fc.id ?? "", name: fc.name ?? "", args: fc.args })),
    });
  }
  if (msg.goAway) events.push({ type: "closed", reason: "Session bientôt terminée par le serveur" });
  return events;
}

/** Connexion à Gemini Live avec un jeton éphémère délivré par notre serveur. */
export class LiveSession {
  private session: Session;

  private constructor(session: Session) {
    this.session = session;
  }

  static async open(onEvent: (e: LiveEvent) => void): Promise<LiveSession> {
    const res = await fetch("/api/token");
    const body = (await res.json().catch(() => ({}))) as { token?: string; model?: string; keyId?: string; error?: string };
    const keyId = body.keyId;
    if (!res.ok || !body.token || !body.model) throw new Error(body.error ?? `Jeton indisponible (HTTP ${res.status})`);
    const ai = new GoogleGenAI({ apiKey: body.token, httpOptions: { apiVersion: "v1beta" } });
    const session = await ai.live.connect({
      model: body.model,
      config: buildLiveConfig(),
      callbacks: {
        onmessage: (msg) => mapServerMessage(msg).forEach(onEvent),
        onerror: (e) => onEvent({ type: "error", message: e.message || "Erreur de connexion", keyId }),
        onclose: (e) => onEvent({ type: "closed", reason: e.reason || "Session terminée", keyId }),
      },
    });
    return new LiveSession(session);
  }

  sendAudio(b64: string): void {
    this.session.sendRealtimeInput({ audio: { data: b64, mimeType: "audio/pcm;rate=16000" } });
  }

  /** Signale une pause du micro (plus d'une seconde sans audio). */
  endAudio(): void {
    this.session.sendRealtimeInput({ audioStreamEnd: true });
  }

  sendText(text: string): void {
    this.session.sendRealtimeInput({ text });
  }

  /** Contexte sans demande de réponse (reprise de séance). */
  sendContext(text: string): void {
    this.session.sendClientContent({ turns: [{ role: "user", parts: [{ text }] }], turnComplete: false });
  }

  sendImage(jpegB64: string): void {
    this.session.sendRealtimeInput({ video: { data: jpegB64, mimeType: "image/jpeg" } });
  }

  respondToTools(responses: { id: string; name: string; response: Record<string, unknown> }[]): void {
    this.session.sendToolResponse({
      functionResponses: responses.map((r) => ({ ...r, scheduling: FunctionResponseScheduling.WHEN_IDLE })),
    });
  }

  close(): void {
    this.session.close();
  }
}
