import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { parseToolCall } from "../../shared/tools.ts";
import { startCapture } from "../audio/capture.ts";
import { AudioPlayer } from "../audio/player.ts";
import type { BoardEngine } from "../board/BoardEngine.ts";
import type { BoardCommand, BoardItem } from "../board/types.ts";
import { LiveSession, type LiveEvent } from "../live/session.ts";
import { DrawQueue } from "../sync/drawQueue.ts";
import { toJpegBase64 } from "./image.ts";
import { initialTranscript, transcriptReducer } from "./transcript.ts";

export type { ChatMessage } from "./transcript.ts";

export type TutorStatus = "idle" | "connecting" | "listening" | "explaining" | "interrupted" | "error";

const INTERRUPTED_MS = 1500;
const MIC_ERROR = "Micro indisponible : tu peux écrire ta question.";

function commandId(cmd: BoardCommand): string {
  return cmd.type === "highlight" ? `${cmd.targetId} (marquage)` : cmd.type === "clear_board" ? "effacement" : cmd.id;
}

/** Relie Gemini Live, l'audio, la file de synchro et le tableau. */
export function useTutor(engine: BoardEngine | null, opts: { syncOffsetMs?: number } = {}) {
  const [status, setStatus] = useState<TutorStatus>("idle");
  const [transcript, dispatch] = useReducer(transcriptReducer, initialTranscript);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [boardItems, setBoardItems] = useState<BoardItem[]>([]);
  const [pendingDraws, setPendingDraws] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const engineRef = useRef(engine);
  engineRef.current = engine;
  const r = useRef({
    session: null as LiveSession | null,
    opening: null as Promise<LiveSession | null> | null,
    player: null as AudioPlayer | null,
    queue: null as DrawQueue<BoardCommand> | null,
    capture: null as { stop(): void; level(): number } | null,
    pendingIds: [] as string[],
    questionAt: 0,
    awaitingAudio: false,
    interruptedUntil: 0,
    connected: false,
    statusShown: "idle" as TutorStatus,
  });

  useEffect(() => {
    if (!engine) return;
    setBoardItems(engine.items());
    return engine.onChange(setBoardItems);
  }, [engine]);

  const boardSummary = useCallback(() => {
    const items = engineRef.current?.items() ?? [];
    return {
      tableau: items.map((i) => `${i.id} : ${i.summary}`),
      en_attente: [...r.current.pendingIds],
    };
  }, []);

  const handleEvent = useCallback((e: LiveEvent) => {
    const s = r.current;
    switch (e.type) {
      case "audio":
        if (s.awaitingAudio) {
          setLatencyMs(Math.round(performance.now() - s.questionAt));
          s.awaitingAudio = false;
        }
        s.player?.enqueue(e.data);
        break;
      case "toolCall": {
        const responses = e.calls.map((c) => {
          const parsed = parseToolCall(c.name, c.args);
          if (!parsed.ok) {
            console.warn("[outil refusé]", parsed.error);
            return { id: c.id, name: c.name, response: { error: parsed.error } };
          }
          s.pendingIds.push(commandId(parsed.command));
          s.queue?.push(parsed.command);
          return { id: c.id, name: c.name, response: { result: "programmé", ...boardSummary() } };
        });
        s.session?.respondToTools(responses);
        break;
      }
      case "interrupted":
        s.player?.flush();
        s.queue?.clear();
        s.pendingIds = [];
        engineRef.current?.finishAnimations();
        s.interruptedUntil = performance.now() + INTERRUPTED_MS;
        dispatch({ type: "interrupted" });
        break;
      case "inputTranscript":
        dispatch({ type: "chunk", role: "user", text: e.text });
        s.questionAt = performance.now();
        s.awaitingAudio = true;
        break;
      case "outputTranscript":
        dispatch({ type: "chunk", role: "prof", text: e.text });
        break;
      case "turnComplete":
        dispatch({ type: "turnEnd" });
        break;
      case "closed":
      case "error":
        s.capture?.stop();
        s.capture = null;
        setMicOn(false);
        s.session = null;
        s.connected = false;
        setError(e.type === "closed" ? e.reason : e.message);
        setStatus("error");
        s.statusShown = "error";
        break;
    }
  }, [boardSummary]);

  const ensureSession = useCallback(async (): Promise<LiveSession | null> => {
    const s = r.current;
    if (s.session) return s.session;
    if (s.opening) return s.opening;
    s.opening = (async () => {
      setStatus("connecting");
      s.statusShown = "connecting";
      setError(null);
      try {
        if (!s.player) {
          s.player = new AudioPlayer();
          s.queue = new DrawQueue<BoardCommand>(s.player, (cmd) => {
            s.pendingIds.shift();
            void engineRef.current?.apply(cmd).then((res) => {
              if (!res.ok) console.warn("[tableau]", res.error);
            });
          }, (opts.syncOffsetMs ?? 0) / 1000);
        }
        await s.player.resume();
        s.session = await LiveSession.open(handleEvent);
        s.connected = true;
        setStatus("listening");
        s.statusShown = "listening";
        return s.session;
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setStatus("error");
        s.statusShown = "error";
        return null;
      } finally {
        s.opening = null;
      }
    })();
    return s.opening;
  }, [handleEvent, opts.syncOffsetMs]);

  // Boucle d'affichage : exécute les dessins arrivés à échéance et met à jour l'état.
  useEffect(() => {
    let frame = 0;
    const loop = () => {
      const s = r.current;
      s.queue?.tick();
      setPendingDraws(s.queue?.pending ?? 0);
      if (s.connected) {
        const next: TutorStatus = performance.now() < s.interruptedUntil
          ? "interrupted"
          : s.player?.isPlaying() ? "explaining" : "listening";
        if (next !== s.statusShown) {
          s.statusShown = next;
          setStatus(next);
        }
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => () => {
    r.current.capture?.stop();
    r.current.session?.close();
  }, []);

  const toggleMic = useCallback(async () => {
    const s = r.current;
    if (s.capture) {
      s.capture.stop();
      s.capture = null;
      s.session?.endAudio();
      setMicOn(false);
      return;
    }
    const session = await ensureSession();
    if (!session) return;
    try {
      s.capture = await startCapture((b64) => s.session?.sendAudio(b64));
      setMicOn(true);
    } catch (err) {
      console.warn("[micro]", err);
      setError(MIC_ERROR);
    }
  }, [ensureSession]);

  const sendText = useCallback(async (text: string) => {
    const t = text.trim();
    if (!t) return;
    const session = await ensureSession();
    if (!session) return;
    dispatch({ type: "sent", text: t, whileSpeaking: !!r.current.player?.isPlaying() });
    r.current.questionAt = performance.now();
    r.current.awaitingAudio = true;
    session.sendText(t);
  }, [ensureSession]);

  const sendImage = useCallback(async (file: File) => {
    const session = await ensureSession();
    if (!session) return;
    session.sendImage(await toJpegBase64(file));
    dispatch({ type: "sent", text: "(photo de l'énoncé envoyée)", whileSpeaking: !!r.current.player?.isPlaying() });
    r.current.questionAt = performance.now();
    r.current.awaitingAudio = true;
    session.sendText("Voici l'énoncé de l'exercice en photo.");
  }, [ensureSession]);

  const reconnect = useCallback(async () => {
    r.current.session?.close();
    r.current.session = null;
    r.current.connected = false;
    await ensureSession();
  }, [ensureSession]);

  const level = useCallback(() => {
    const s = r.current;
    return s.player?.isPlaying() ? s.player.level() : (s.capture?.level() ?? 0);
  }, []);

  return { status, messages: transcript.messages, latencyMs, micOn, boardItems, pendingDraws, error, toggleMic, sendText, sendImage, reconnect, level };
}
