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
import { FreshIds } from "./freshIds.ts";
import { brainLabel, fetchLesson } from "./lessonApi.ts";
import { needsDeepThinking } from "../../shared/lesson.ts";
import { LessonPlayer } from "./lessonPlayer.ts";
import { buildLessonPrompt } from "./lessonPrompt.ts";
import { asksToStop } from "./speech.ts";
import { SessionSlot } from "./sessionSlot.ts";
import { checkCommand } from "./toolGate.ts";
import { initialTranscript, transcriptReducer, type ChatMessage } from "./transcript.ts";
import { friendlyError, keySwitchFor } from "../live/errors.ts";
import { reportKeyFailure } from "../keys/api.ts";
import type { KeyFailure } from "../../shared/keys.ts";
import type { DrawCall } from "../../shared/lesson.ts";

export type { ChatMessage } from "./transcript.ts";

export type TutorStatus = "idle" | "connecting" | "listening" | "preparing" | "explaining" | "interrupted" | "error";

const INTERRUPTED_MS = 1500;
/**
 * Session vocale fermée après avoir servi au moins ce temps : on en rouvre une sans rien dire à l'élève.
 * Une session qui meurt plus vite (clé refusée, réseau coupé) affiche l'erreur, sans boucler.
 */
const REOPEN_AFTER_MS = 10_000;
/** Question posée à la voix : fin supposée après ce silence, selon que la voix a déjà accusé réception ou non. */
const HEARD_ANSWERED_MS = 350;
const HEARD_SILENT_MS = 1500;
const LESSON_TICK_MS = 150;
const BRAIN_DOWN = "Désolé, je n'arrive pas à réfléchir pour l'instant. Réessaie dans une minute.";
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

interface Scheduled {
  command: BoardCommand;
  call: DrawCall;
}

function commandId(cmd: BoardCommand): string {
  return cmd.type === "highlight" ? `${cmd.targetId} (marquage)` : cmd.type === "new_section" ? "nouvelle partie" : cmd.id;
}

/** Relie la voix (Gemini Live), le cerveau (leçon préparée côté serveur), l'audio et le tableau. */
export function useTutor(engine: BoardEngine | null, opts: { syncOffsetMs?: number } = {}) {
  const [status, setStatus] = useState<TutorStatus>("idle");
  const [transcript, dispatch] = useReducer(transcriptReducer, initialTranscript);
  const messagesRef = useRef(transcript.messages);
  const seanceRef = useRef<string | undefined>(undefined);
  messagesRef.current = transcript.messages;
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  /** Cerveau qui a préparé la dernière réponse : Claude ou Gemini. */
  const [brain, setBrain] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [boardItems, setBoardItems] = useState<BoardItem[]>([]);
  const [pendingDraws, setPendingDraws] = useState(0);
  /** Le cerveau prépare la réponse : rien n'en a encore été dit. */
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const engineRef = useRef(engine);
  engineRef.current = engine;
  const r = useRef({
    slot: new SessionSlot<LiveSession>(),
    opening: null as Promise<LiveSession | null> | null,
    /** Bascule vers une autre clé en cours. */
    switching: null as Promise<void> | null,
    mic: null as MicSwitch<Capture> | null,
    player: null as AudioPlayer | null,
    /** Dessins programmés, avec l'appel du cerveau d'où ils viennent (pour les refaire s'ils sont abandonnés). */
    queue: null as DrawQueue<Scheduled> | null,
    pendingIds: [] as string[],
    questionAt: 0,
    awaitingAudio: false,
    lesson: null as LessonPlayer | null,
    /** Demande en cours au cerveau. */
    thinking: null as AbortController | null,
    /** Dernière image de la séance : le cerveau la revoit à chaque question. */
    lastImage: "",
    /** Dessins de l'élève déjà montrés au prof : l'image du tableau n'est renvoyée que s'ils ont changé. */
    studentSeen: "",
    /** Question en train d'être entendue, et la dernière envoyée au cerveau (si la transcription continue). */
    heard: "",
    heardAt: 0,
    heardAnswered: false,
    launchedVoice: "",
    /** Ids de la leçon en cours : elle n'écrase pas les éléments des précédentes. */
    ids: new FreshIds([]),
    /** Dernière phrase de la leçon envoyée à la voix : redite après un bruit, elle ne s'affiche pas deux fois. */
    lastSaid: "",
    /** Changements de clé automatiques d'affilée, remis à zéro dès que le prof répond. */
    keySwitches: 0,
    interruptedUntil: 0,
    /** Ouverture de la session vocale en cours (0 tant qu'elle n'est pas ouverte). */
    openedAt: 0,
    /** Le serveur a annoncé la fin de la session : on en change à la fin de la phrase en cours. */
    renewVoice: false,
    connected: false,
    statusShown: "idle" as TutorStatus,
  });

  useEffect(() => {
    if (!engine) return;
    setBoardItems(engine.items());
    return engine.onChange(setBoardItems);
  }, [engine]);

  /** Valide puis programme les dessins d'un temps de la leçon ; ceux qui casseraient le tableau sont ignorés. */
  const drawBeat = useCallback((calls: DrawCall[]) => {
    const s = r.current;
    for (const c of calls) {
      const parsed = parseToolCall(c.tool, c.args);
      if (parsed.ok) parsed.command = s.ids.apply(parsed.command);
      const known = new Set([...(engineRef.current?.items() ?? []).map((i) => i.id), ...s.pendingIds]);
      const refused = parsed.ok ? checkCommand(parsed.command, known) : parsed.error;
      if (!parsed.ok || refused) {
        console.warn("[dessin refusé]", refused);
        trace(s.player, "refused", `${c.tool} : ${refused}`);
        continue;
      }
      s.pendingIds.push(commandId(parsed.command));
      s.queue?.push({ command: parsed.command, call: c });
    }
  }, []);

  /** Abandonne les dessins pas encore faits ; ils seront refaits si leur phrase est redite. */
  const dropDrawings = useCallback(() => {
    const s = r.current;
    const dropped = s.queue?.clear() ?? [];
    s.lesson?.undrawn(dropped.map((d) => d.call));
    s.pendingIds = [];
    engineRef.current?.cancelPending();
  }, []);

  /** Coupe le son et abandonne les dessins pas encore faits. */
  const silence = useCallback(() => {
    r.current.player?.flush();
    dropDrawings();
  }, [dropDrawings]);

  /** Arrête le prof net : réflexion, voix et dessins. Il garde ce qu'il lui restait à dire, pour « continue ». */
  const stop = useCallback(() => {
    const s = r.current;
    if (!s.lesson?.active && !s.player?.isPlaying()) return;
    trace(s.player, "stop");
    s.thinking?.abort();
    s.lesson?.stop(); // avant de vider le lecteur : la phrase qu'on entend reste à dire
    silence();
    s.heard = "";
    s.launchedVoice = "";
    s.awaitingAudio = false;
    s.interruptedUntil = performance.now() + INTERRUPTED_MS;
    dispatch({ type: "turnEnd" });
  }, [silence]);

  /** Envoie la question au cerveau et joue sa réponse ; remplace la leçon en cours. */
  const launch = useCallback(async (question: string, corrected?: string) => {
    const s = r.current;
    const lesson = s.lesson;
    if (!lesson) return;
    const remaining = lesson.remaining();
    s.thinking?.abort();
    if (asksToStop(question)) {
      lesson.stop();
      return;
    }
    const thinking = new AbortController();
    s.thinking = thinking;
    lesson.start();
    s.ids = new FreshIds([...(engineRef.current?.items() ?? []).map((i) => i.id), ...s.pendingIds]);
    s.lastSaid = "";
    trace(s.player, "think", question);
    // Ce que l'élève a dessiné lui-même : résumé à chaque question, image seulement s'il a changé quelque chose.
    const engine = engineRef.current;
    const student = engine?.studentNotes() ?? [];
    const version = engine?.studentVersion() ?? "";
    let boardImage = "";
    if (engine && version && version !== s.studentSeen) {
      s.studentSeen = version;
      const blob = await engine.studentImage().catch(() => null);
      if (blob) boardImage = await toJpegBase64(blob, 1280).catch(() => "");
      if (s.thinking !== thinking) return;
    }
    const { prompt, history } = buildLessonPrompt({
      question,
      messages: messagesRef.current,
      board: (engine?.items() ?? []).map((i) => `${i.id} : ${i.summary}`),
      remaining,
      hasImage: s.lastImage !== "",
      student,
      hasBoardImage: boardImage !== "",
      ...(corrected ? { corrected } : {}),
    });
    try {
      const count = await fetchLesson({ prompt, ...(history ? { history } : {}), ...(seanceRef.current ? { seance: seanceRef.current } : {}), deep: needsDeepThinking(question, s.lastImage !== "" || boardImage !== ""), ...(s.lastImage ? { image: s.lastImage } : {}), ...(boardImage ? { board: boardImage } : {}) }, thinking.signal, (beat) => {
        if (s.thinking !== thinking) return;
        trace(s.player, "beat", beat.say);
        lesson.add(beat);
      }, (name) => setBrain(brainLabel(name)));
      if (s.thinking !== thinking) return;
      if (count === 0) throw new Error("le prof n'a rien préparé, repose ta question");
    } catch (err) {
      if (thinking.signal.aborted || s.thinking !== thinking) return;
      const reason = err instanceof Error ? err.message : String(err);
      console.warn("[leçon]", reason);
      trace(s.player, "lessonError", reason);
      setError(friendlyError(reason));
      if (lesson.preparing) lesson.add({ say: BRAIN_DOWN, draw: [] });
    }
    lesson.finish();
  }, []);

  const handleEvent = useCallback((e: LiveEvent) => {
    const s = r.current;
    trace(s.player, e.type, e.type === "audio" ? String(e.data.length) : "text" in e ? e.text : e.type === "closed" ? e.reason : e.type === "error" ? e.message : "");
    switch (e.type) {
      case "audio":
        s.lesson?.voice();
        s.heardAnswered = true;
        s.keySwitches = 0;
        if (!s.lesson?.saying) break; // la voix réagit d'elle-même au micro : seul le cerveau répond
        if (s.awaitingAudio) {
          setLatencyMs(Math.round(performance.now() - s.questionAt));
          s.awaitingAudio = false;
        }
        s.player?.enqueue(e.data);
        break;
      case "interrupted":
        if (!s.lesson?.saying && !s.player?.isPlaying()) {
          s.lesson?.rewind(); // seule la réaction muette de la voix est coupée
          break;
        }
        s.lesson?.interrupted(); // avant de vider le lecteur : la phrase qu'on entendait reste à redire
        silence();
        s.interruptedUntil = performance.now() + INTERRUPTED_MS;
        dispatch({ type: "interrupted" });
        break;
      case "inputTranscript":
        // L'élève parle par-dessus le prof : la voix a souvent fini d'envoyer sa phrase, Gemini ne signale alors rien.
        if (s.player?.isPlaying()) {
          s.lesson?.cut();
          silence();
          s.interruptedUntil = performance.now() + INTERRUPTED_MS;
          dispatch({ type: "interrupted" });
        }
        dispatch({ type: "chunk", role: "user", text: e.text });
        // Transcription en retard : la suite complète la question déjà partie, tant que rien n'a été répondu.
        if (!s.heard && s.launchedVoice && s.lesson?.preparing) s.heard = s.launchedVoice;
        if (!s.heard) s.heardAnswered = false;
        s.heard += e.text;
        s.heardAt = performance.now();
        s.lesson?.hold();
        s.questionAt = performance.now();
        s.awaitingAudio = true;
        break;
      case "outputTranscript":
        break; // le texte exact des phrases est déjà affiché
      case "goAway":
        s.renewVoice = true;
        if (!s.lesson?.saying) renew();
        break;
      case "turnComplete": {
        const spoke = s.lesson?.saying;
        s.lesson?.turnComplete();
        if (s.renewVoice) renew(); // avant la phrase suivante : elle partira dans la nouvelle session
        // Les phrases d'une même leçon forment un seul message.
        if (spoke && !s.lesson?.active) dispatch({ type: "turnEnd" });
        break;
      }
      case "closed":
      case "error":
        s.slot.drop(); // ferme aussi la socket (goAway) ; ses événements suivants sont ignorés
        s.connected = false;
        s.lesson?.rewind(); // avant de vider le lecteur : la phrase qu'on entendait, et les suivantes, restent à dire
        s.player?.flush();
        dropDrawings();
        const reason = e.type === "closed" ? e.reason : e.message;
        const failure = keySwitchFor(reason, e.keyId, s.keySwitches);
        if (!failure && s.openedAt > 0 && performance.now() - s.openedAt >= REOPEN_AFTER_MS) {
          // Session coupée après avoir bien marché : on en rouvre une, la phrase coupée sera redite.
          console.info(`[voix] session fermée (${reason}), réouverture`);
          trace(s.player, "reopen", reason);
          s.openedAt = 0;
          void ensureRef.current();
          break;
        }
        if (failure && e.keyId) {
          // Clé épuisée ou refusée : on la signale, et on repart tout seul avec la clé suivante.
          s.keySwitches++;
          setError(null);
          setStatus("connecting");
          s.statusShown = "connecting";
          const switching = switchKey(e.keyId, failure, reason).finally(() => {
            if (s.switching === switching) s.switching = null;
          });
          s.switching = switching;
          break;
        }
        s.mic?.stop();
        setMicOn(false);
        s.thinking?.abort();
        s.lesson?.cancel();
        setError(friendlyError(reason));
        setStatus("error");
        s.statusShown = "error";
        break;
    }
  }, []);

  /** Ferme la session qui va expirer et en ouvre une autre ; le son déjà reçu continue de jouer. */
  const renew = useCallback(() => {
    const s = r.current;
    s.renewVoice = false;
    trace(s.player, "renew");
    s.slot.drop();
    s.connected = false;
    void ensureRef.current();
  }, []);

  /** Change de clé puis rouvre la session ; la leçon en cours reprend toute seule là où elle en était. */
  const switchKey = useCallback(async (keyId: string, failure: KeyFailure, reason: string) => {
    const s = r.current;
    const next = await reportKeyFailure(keyId, failure).catch(() => false);
    if (!next) {
      s.mic?.stop();
      setMicOn(false);
      s.thinking?.abort();
      s.lesson?.cancel();
      setError(friendlyError(reason));
      setStatus("error");
      s.statusShown = "error";
      return;
    }
    console.info(`[clés] clé ${keyId} écartée (${failure}), passage à la suivante`);
    if (s.opening) await s.opening; // l'ouverture qui vient d'échouer n'est pas forcément terminée
    await ensureRef.current();
  }, []);

  /** Fait lire un texte par la voix et affiche ce texte exact, une seule fois même s'il est redit. */
  const read = useCallback((text: string) => {
    const s = r.current;
    s.launchedVoice = ""; // la réponse commence : ce que l'élève dira maintenant est une autre demande
    s.slot.current?.sendText(`DIS : ${text}`);
    if (text !== s.lastSaid) dispatch({ type: "chunk", role: "prof", text: ` ${text}` });
    s.lastSaid = text;
  }, []);

  /** Lecteur audio, file de dessins et lecteur de leçon, créés au premier usage. */
  const ensurePlayer = useCallback(() => {
    const s = r.current;
    if (!s.player) {
      s.player = new AudioPlayer();
      s.queue = new DrawQueue<Scheduled>(s.player, ({ command: cmd, call }) => {
        s.pendingIds.shift();
        trace(s.player, "draw", cmd.type + ":" + ("id" in cmd ? cmd.id : ""));
        void engineRef.current?.apply(cmd).then((res) => {
          if (!res.ok && res.cancelled) s.lesson?.undrawn([call]);
          else if (!res.ok) {
            console.warn("[tableau]", res.error);
            trace(s.player, "drawError", res.error);
          }
        });
      }, (opts.syncOffsetMs ?? 0) / 1000);
    }
    s.lesson ??= new LessonPlayer({
      speak: (text) => read(text),
      draw: drawBeat,
      now: () => performance.now(),
      voicePlaying: () => r.current.player?.isPlaying() ?? false,
      bufferedSec: () => { const p = r.current.player; return p ? Math.max(0, p.enqueuedEnd() - p.now()) : 0; },
    });
    return s.player;
  }, [drawBeat, read, opts.syncOffsetMs]);

  const ensureSession = useCallback(async (): Promise<LiveSession | null> => {
    const s = r.current;
    if (s.slot.current) return s.slot.current;
    if (s.opening) return s.opening;
    s.opening = (async () => {
      setStatus("connecting");
      s.statusShown = "connecting";
      setError(null);
      let gen = -1;
      try {
        await ensurePlayer().resume();
        s.openedAt = 0;
        gen = s.slot.begin();
        const session = await LiveSession.open((e) => {
          if (s.slot.isCurrent(gen)) handleEvent(e);
        });
        if (!s.slot.attach(gen, session)) return null;
        s.connected = true;
        s.openedAt = performance.now();
        setStatus("listening");
        s.statusShown = "listening";
        return session;
      } catch (err) {
        // Session refusée pendant l'ouverture : l'événement « closed » l'a déjà traitée (bascule de clé ou erreur affichée).
        if (gen !== -1 && !s.slot.isCurrent(gen)) return null;
        s.thinking?.abort();
        s.lesson?.cancel();
        setError(friendlyError(err instanceof Error ? err.message : String(err)));
        setStatus("error");
        s.statusShown = "error";
        return null;
      } finally {
        s.opening = null;
      }
    })();
    return s.opening;
  }, [handleEvent, ensurePlayer]);

  // Boucle d'affichage : exécute les dessins arrivés à échéance et met à jour l'état.
  useEffect(() => {
    let frame = 0;
    const loop = () => {
      const s = r.current;
      s.queue?.tick();
      setPendingDraws((s.queue?.pending ?? 0) + (engineRef.current?.pending ?? 0));
      setThinking(s.lesson?.preparing ?? false);
      if (s.connected) {
        const next: TutorStatus = performance.now() < s.interruptedUntil
          ? "interrupted"
          : s.lesson?.preparing ? "preparing" : s.player?.isPlaying() || s.lesson?.active ? "explaining" : "listening";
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

  // La leçon avance ici et non à chaque image : un onglet en arrière-plan ne doit pas couper le prof.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const s = r.current;
      if (!s.slot.current) return;
      if (s.heard && performance.now() - s.heardAt > (s.heardAnswered ? HEARD_ANSWERED_MS : HEARD_SILENT_MS)) {
        const question = s.heard.trim();
        s.launchedVoice = s.heard;
        s.heard = "";
        void launch(question);
      }
      s.lesson?.tick();
    }, LESSON_TICK_MS);
    return () => window.clearInterval(timer);
  }, [launch]);

  const ensureRef = useRef(ensureSession);
  ensureRef.current = ensureSession;

  useEffect(() => () => {
    r.current.mic?.stop();
    r.current.thinking?.abort();
    r.current.slot.drop();
  }, []);

  const toggleMic = useCallback(async () => {
    const s = r.current;
    s.mic ??= new MicSwitch<Capture>(async () => {
      let session = await ensureRef.current();
      while (!session && s.switching) {
        await s.switching;
        session = s.slot.current;
      }
      if (!session) throw new NoSession();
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

  /** Question écrite : le cerveau prépare la réponse pendant que la session vocale s'ouvre. */
  const submit = useCallback((text: string, question: string, image?: string, edit?: { index: number; old: string }) => {
    const s = r.current;
    ensurePlayer();
    if (edit) dispatch({ type: "edited", index: edit.index, text });
    else dispatch({ type: "sent", text, ...(image ? { image } : {}), whileSpeaking: !!s.player?.isPlaying() });
    s.lesson?.cut();
    silence();
    s.questionAt = performance.now();
    s.awaitingAudio = true;
    s.heard = "";
    s.launchedVoice = "";
    setError(null);
    trace(s.player, "question", question);
    void launch(question, edit?.old);
    void ensureSession();
  }, [launch, silence, ensurePlayer, ensureSession]);

  /** L'élève corrige un de ses messages : la conversation repart de là et le prof répond à la version corrigée. */
  const editMessage = useCallback((index: number, text: string) => {
    const t = text.trim();
    const old = messagesRef.current[index];
    if (!t || old?.role !== "user" || t === old.text) return;
    // La réponse à l'ancienne version est abandonnée : rien à reprendre ensuite.
    r.current.thinking?.abort();
    r.current.lesson?.cancel();
    // Le cerveau ne doit voir que la conversation d'avant ce message.
    messagesRef.current = messagesRef.current.slice(0, index);
    submit(t, t, undefined, { index, old: old.text });
  }, [submit]);

  const sendText = useCallback(async (text: string) => {
    const t = text.trim();
    if (!t) return;
    submit(t, t);
  }, [submit]);

  /** Envoie une image (énoncé, schéma…) au cerveau avec la question écrite à côté. */
  const sendImage = useCallback(async (file: File, text = "") => {
    let jpeg: string, thumb: string;
    try {
      [jpeg, thumb] = await Promise.all([toJpegBase64(file), toThumbnail(file)]);
    } catch (err) {
      console.warn("[photo]", err);
      setError(IMAGE_ERROR);
      return;
    }
    const t = text.trim();
    r.current.lastImage = jpeg;
    submit(t, t || "Voici une image : regarde-la et explique-moi.", thumb);
  }, [submit]);

  const reconnect = useCallback(async () => {
    r.current.slot.drop();
    r.current.connected = false;
    await ensureSession();
  }, [ensureSession]);

  /**
   * Changement de séance : coupe la session Gemini en cours (la prochaine question en ouvrira
   * une nouvelle ; le cerveau reçoit la conversation et le tableau de la séance) et affiche ses messages.
   */
  /** Séance en cours : le serveur garde une session Claude par séance. */
  const setSeance = useCallback((id: string) => {
    seanceRef.current = id;
  }, []);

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
    s.thinking?.abort();
    s.lesson?.cancel();
    s.lastImage = "";
    s.heard = "";
    s.launchedVoice = "";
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

  return { status, messages: transcript.messages, latencyMs, brain, micOn, boardItems, pendingDraws, thinking, error, stop, toggleMic, sendText, sendImage, editMessage, reconnect, switchSeance, setSeance, level };
}
