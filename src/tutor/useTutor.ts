import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { parseToolCall } from "../../shared/tools.ts";
import { startCapture } from "../audio/capture.ts";
import { MicSwitch } from "../audio/micSwitch.ts";
import { AudioPlayer } from "../audio/player.ts";
import type { BoardEngine } from "../board/BoardEngine.ts";
import type { BoardCommand, BoardItem } from "../board/types.ts";
import { LiveSession, type LiveEvent } from "../live/session.ts";
import { DrawQueue } from "../sync/drawQueue.ts";
import { toJpegBase64, toThumbnail } from "./image.ts";
import { CONTINUE_AFTER_INTERRUPT_MS, CONTINUE_AFTER_MS, nextNudge, WRITE_PROMPT } from "./continuation.ts";
import { SessionSlot } from "./sessionSlot.ts";
import { checkCommand } from "./toolGate.ts";
import { initialTranscript, transcriptReducer, type ChatMessage } from "./transcript.ts";
import { buildResumeContext } from "./resume.ts";
import { friendlyError, keySwitchFor } from "../live/errors.ts";
import { reportKeyFailure } from "../keys/api.ts";
import type { KeyFailure } from "../../shared/keys.ts";

export type { ChatMessage } from "./transcript.ts";

export type TutorStatus = "idle" | "connecting" | "listening" | "explaining" | "interrupted" | "error";

const INTERRUPTED_MS = 1500;
const MIC_ERROR = "Micro indisponible : tu peux écrire ta question.";
const IMAGE_ERROR = "Impossible de lire cette image. Essaie une photo en JPEG ou PNG.";

class NoSession extends Error {}

/** Journal de synchro (dev) : window.__tutorLog. */
function trace(player: AudioPlayer | null, what: string, detail = "") {
  if (!import.meta.env.DEV) return;
  const w = window as unknown as { __tutorLog?: unknown[] };
  (w.__tutorLog ??= []).push({ t: Math.round(performance.now()), audioNow: player ? +player.now().toFixed(2) : null, audioEnd: player ? +player.enqueuedEnd().toFixed(2) : null, what, detail });
}
type Capture = Awaited<ReturnType<typeof startCapture>>;

function commandId(cmd: BoardCommand): string {
  return cmd.type === "highlight" ? `${cmd.targetId} (marquage)` : cmd.type === "new_section" ? "nouvelle partie" : cmd.id;
}

/** Relie Gemini Live, l'audio, la file de synchro et le tableau. */
export function useTutor(engine: BoardEngine | null, opts: { syncOffsetMs?: number } = {}) {
  const [status, setStatus] = useState<TutorStatus>("idle");
  const [transcript, dispatch] = useReducer(transcriptReducer, initialTranscript);
  const messagesRef = useRef(transcript.messages);
  messagesRef.current = transcript.messages;
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [boardItems, setBoardItems] = useState<BoardItem[]>([]);
  const [pendingDraws, setPendingDraws] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const engineRef = useRef(engine);
  engineRef.current = engine;
  const r = useRef({
    slot: new SessionSlot<LiveSession>(),
    opening: null as Promise<LiveSession | null> | null,
    mic: null as MicSwitch<Capture> | null,
    player: null as AudioPlayer | null,
    queue: null as DrawQueue<BoardCommand> | null,
    pendingIds: [] as string[],
    questionAt: 0,
    awaitingAudio: false,
    /** Dernière question écrite, renvoyée si la session tombe avant d'y répondre (changement de clé). */
    lastQuestion: "",
    lastImage: "",
    /** Changements de clé automatiques d'affilée, remis à zéro dès que le prof répond. */
    keySwitches: 0,
    /** Texte dit par le prof pendant son dernier tour, pour savoir s'il a fini (question finale). */
    turnText: "",
    turnDone: false,
    /** Vrais appels d'outils pendant ce tour, et tour coupé par l'élève (ou un bruit). */
    turnCalls: 0,
    turnInterrupted: false,
    /** Relances automatiques depuis la dernière question de l'élève. */
    autoContinues: 0,
    /** Change à chaque signe de vie (voix du prof, élève, interruption) : annule une relance prévue. */
    activity: 0,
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

  /**
   * Le prof a fini son tour : s'il s'est arrêté sans poser de question, son explication n'est pas
   * finie. On attend la fin de sa voix puis un court silence, et on le relance (message invisible).
   * Même chose s'il a récité ses outils sans les appeler. Jamais si l'élève lui a dit d'arrêter.
   */
  const scheduleContinue = useCallback(() => {
    const s = r.current;
    const seen = s.activity;
    const check = () => {
      if (s.activity !== seen || !s.slot.current) return;
      if (s.player?.isPlaying()) {
        window.setTimeout(check, 250);
        return;
      }
      window.setTimeout(() => {
        const session = s.slot.current;
        if (s.activity !== seen || !session || s.player?.isPlaying()) return;
        const studentText = messagesRef.current.filter((m) => m.role === "user").at(-1)?.text ?? "";
        const nudge = nextNudge({ turnText: s.turnText, realCalls: s.turnCalls, autoCount: s.autoContinues, studentText });
        if (!nudge) return;
        s.autoContinues++;
        trace(s.player, nudge === WRITE_PROMPT ? "autoWrite" : "autoContinue", String(s.autoContinues));
        session.sendText(nudge);
      }, s.turnInterrupted ? CONTINUE_AFTER_INTERRUPT_MS : CONTINUE_AFTER_MS);
    };
    window.setTimeout(check, 250);
  }, []);

  const handleEvent = useCallback((e: LiveEvent) => {
    const s = r.current;
    if (s.turnDone && (e.type === "audio" || e.type === "toolCall")) {
      // Le prof commence un nouveau tour.
      s.turnText = "";
      s.turnCalls = 0;
      s.turnInterrupted = false;
      s.turnDone = false;
    }
    trace(s.player, e.type, e.type === "toolCall" ? e.calls.map((c) => c.name + ":" + String((c.args as { id?: string; target_id?: string })?.id ?? (c.args as { target_id?: string })?.target_id ?? "")).join(",") : e.type === "audio" ? String(e.data.length) : "text" in e ? e.text : e.type === "closed" ? e.reason : e.type === "error" ? e.message : "");
    switch (e.type) {
      case "audio":
        s.activity++;
        if (s.awaitingAudio) {
          setLatencyMs(Math.round(performance.now() - s.questionAt));
          s.awaitingAudio = false;
        }
        s.keySwitches = 0;
        s.player?.enqueue(e.data);
        break;
      case "toolCall": {
        s.activity++;
        s.turnCalls += e.calls.length;
        const responses = e.calls.map((c) => {
          const parsed = parseToolCall(c.name, c.args);
          if (!parsed.ok) {
            console.warn("[outil refusé]", parsed.error);
            return { id: c.id, name: c.name, response: { error: parsed.error } };
          }
          const known = new Set([...(engineRef.current?.items() ?? []).map((i) => i.id), ...s.pendingIds]);
          const refused = checkCommand(parsed.command, known);
          if (refused) {
            console.warn("[outil refusé]", refused);
            trace(s.player, "refused", `${c.name} : ${refused}`);
            return { id: c.id, name: c.name, response: { error: refused } };
          }
          s.pendingIds.push(commandId(parsed.command));
          s.queue?.push(parsed.command);
          return { id: c.id, name: c.name, response: { result: "programmé", ...boardSummary() } };
        });
        s.slot.current?.respondToTools(responses);
        break;
      }
      case "interrupted":
        s.player?.flush();
        s.queue?.clear();
        s.pendingIds = [];
        engineRef.current?.cancelPending();
        s.interruptedUntil = performance.now() + INTERRUPTED_MS;
        s.turnInterrupted = true;
        s.activity++;
        dispatch({ type: "interrupted" });
        break;
      case "inputTranscript":
        dispatch({ type: "chunk", role: "user", text: e.text });
        s.activity++;
        s.autoContinues = 0;
        s.questionAt = performance.now();
        s.awaitingAudio = true;
        break;
      case "outputTranscript":
        dispatch({ type: "chunk", role: "prof", text: e.text });
        s.turnText += e.text;
        break;
      case "turnComplete":
        dispatch({ type: "turnEnd" });
        s.turnDone = true;
        scheduleContinue();
        break;
      case "closed":
      case "error":
        s.mic?.stop();
        setMicOn(false);
        s.slot.drop(); // ferme aussi la socket (goAway) ; ses événements suivants sont ignorés
        s.connected = false;
        s.player?.flush();
        s.queue?.clear();
        s.pendingIds = [];
        engineRef.current?.cancelPending();
        const reason = e.type === "closed" ? e.reason : e.message;
        const failure = keySwitchFor(reason, e.keyId, s.keySwitches);
        if (failure && e.keyId) {
          // Clé épuisée ou refusée : on la signale, et on repart tout seul avec la clé suivante.
          s.keySwitches++;
          setError(null);
          setStatus("connecting");
          s.statusShown = "connecting";
          void switchKey(e.keyId, failure, reason);
          break;
        }
        setError(friendlyError(reason));
        setStatus("error");
        s.statusShown = "error";
        break;
    }
  }, [boardSummary, scheduleContinue]);

  /** Change de clé puis rouvre la session ; renvoie la question restée sans réponse. */
  const switchKey = useCallback(async (keyId: string, failure: KeyFailure, reason: string) => {
    const s = r.current;
    const next = await reportKeyFailure(keyId, failure).catch(() => false);
    if (!next) {
      setError(friendlyError(reason));
      setStatus("error");
      s.statusShown = "error";
      return;
    }
    console.info(`[clés] clé ${keyId} écartée (${failure}), passage à la suivante`);
    const session = await ensureRef.current();
    if (session && s.awaitingAudio && s.lastQuestion) {
      s.questionAt = performance.now();
      if (s.lastImage) session.sendImage(s.lastImage);
      session.sendText(s.lastQuestion);
    }
  }, []);

  const ensureSession = useCallback(async (): Promise<LiveSession | null> => {
    const s = r.current;
    if (s.slot.current) return s.slot.current;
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
            trace(s.player, "draw", cmd.type + ":" + ("id" in cmd ? cmd.id : ""));
            void engineRef.current?.apply(cmd).then((res) => {
              if (!res.ok) {
                console.warn("[tableau]", res.error);
                trace(s.player, "drawError", res.error);
              }
            });
          }, (opts.syncOffsetMs ?? 0) / 1000);
        }
        await s.player.resume();
        const gen = s.slot.begin();
        const session = await LiveSession.open((e) => {
          if (s.slot.isCurrent(gen)) handleEvent(e);
        });
        if (!s.slot.attach(gen, session)) return null;
        // Nouvelle session après une coupure : Gemini ne se souvient de rien, on lui redonne la séance.
        const resume = buildResumeContext(messagesRef.current, boardSummary().tableau);
        if (resume) session.sendContext(resume);
        s.connected = true;
        setStatus("listening");
        s.statusShown = "listening";
        return session;
      } catch (err) {
        setError(friendlyError(err instanceof Error ? err.message : String(err)));
        setStatus("error");
        s.statusShown = "error";
        return null;
      } finally {
        s.opening = null;
      }
    })();
    return s.opening;
  }, [handleEvent, boardSummary, opts.syncOffsetMs]);

  // Boucle d'affichage : exécute les dessins arrivés à échéance et met à jour l'état.
  useEffect(() => {
    let frame = 0;
    const loop = () => {
      const s = r.current;
      s.queue?.tick();
      setPendingDraws((s.queue?.pending ?? 0) + (engineRef.current?.pending ?? 0));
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

  const ensureRef = useRef(ensureSession);
  ensureRef.current = ensureSession;

  useEffect(() => () => {
    r.current.mic?.stop();
    r.current.slot.drop();
  }, []);

  const toggleMic = useCallback(async () => {
    const s = r.current;
    s.mic ??= new MicSwitch<Capture>(async () => {
      if (!(await ensureRef.current())) throw new NoSession();
      return startCapture((b64) => s.slot.current?.sendAudio(b64));
    });
    try {
      const on = await s.mic.toggle();
      setMicOn(on);
      if (!on) s.slot.current?.endAudio();
    } catch (err) {
      setMicOn(false);
      if (err instanceof NoSession) return; // l'erreur de connexion est déjà affichée
      console.warn("[micro]", err);
      setError(MIC_ERROR);
    }
  }, []);

  const sendText = useCallback(async (text: string) => {
    const t = text.trim();
    if (!t) return;
    const session = await ensureSession();
    if (!session) return;
    dispatch({ type: "sent", text: t, whileSpeaking: !!r.current.player?.isPlaying() });
    r.current.questionAt = performance.now();
    r.current.awaitingAudio = true;
    r.current.lastQuestion = t;
    r.current.lastImage = "";
    r.current.autoContinues = 0;
    r.current.activity++;
    trace(r.current.player, "question", t);
    session.sendText(t);
  }, [ensureSession]);

  /** Envoie une image (énoncé, schéma…) avec la question écrite à côté, en un seul message. */
  const sendImage = useCallback(async (file: File, text = "") => {
    let jpeg: string, thumb: string;
    try {
      [jpeg, thumb] = await Promise.all([toJpegBase64(file), toThumbnail(file)]);
    } catch (err) {
      console.warn("[photo]", err);
      setError(IMAGE_ERROR);
      return;
    }
    const session = await ensureSession();
    if (!session) return;
    const t = text.trim();
    const question = t || "Voici une image : regarde-la et explique-moi.";
    dispatch({ type: "sent", text: t, image: thumb, whileSpeaking: !!r.current.player?.isPlaying() });
    r.current.questionAt = performance.now();
    r.current.awaitingAudio = true;
    r.current.lastQuestion = question;
    r.current.lastImage = jpeg;
    r.current.autoContinues = 0;
    r.current.activity++;
    trace(r.current.player, "question", "[image] " + question);
    session.sendImage(jpeg);
    session.sendText(question);
  }, [ensureSession]);

  const reconnect = useCallback(async () => {
    r.current.slot.drop();
    r.current.connected = false;
    await ensureSession();
  }, [ensureSession]);

  /**
   * Changement de séance : coupe la session Gemini en cours (la prochaine question en ouvrira
   * une nouvelle, qui recevra la conversation et le tableau de la séance) et affiche ses messages.
   */
  const switchSeance = useCallback((messages: ChatMessage[]) => {
    const s = r.current;
    s.mic?.stop();
    setMicOn(false);
    s.slot.drop();
    s.connected = false;
    s.player?.flush();
    s.queue?.clear();
    s.pendingIds = [];
    s.awaitingAudio = false;
    s.activity++;
    s.turnText = "";
    s.turnCalls = 0;
    setError(null);
    setLatencyMs(null);
    setStatus("idle");
    s.statusShown = "idle";
    dispatch({ type: "load", messages });
  }, []);

  const level = useCallback(() => {
    const s = r.current;
    return s.player?.isPlaying() ? s.player.level() : (s.mic?.active?.level() ?? 0);
  }, []);

  return { status, messages: transcript.messages, latencyMs, micOn, boardItems, pendingDraws, error, toggleMic, sendText, sendImage, reconnect, switchSeance, level };
}
