import { useCallback, useEffect, useRef, useState } from "react";
import type { BoardEngine, BoardSnapshot } from "../board/BoardEngine.ts";
import type { BoardItem } from "../board/types.ts";
import type { ChatMessage } from "../tutor/transcript.ts";
import type { SeanceInfo } from "../../shared/seance.ts";
import { listSeances, loadSeance, newSeanceId, saveDecision, saveSeance, seanceTitle } from "./seance.ts";

/** Délai d'enregistrement automatique après le dernier changement (ms). */
const AUTOSAVE_MS = 1500;

interface TutorView {
  messages: ChatMessage[];
  boardItems: BoardItem[];
  pendingDraws: number;
  switchSeance(messages: ChatMessage[]): void;
}

/**
 * Séances de révision : la séance courante s'enregistre toute seule ; on peut en commencer
 * une nouvelle (tableau vierge) ou rouvrir une ancienne avec son tableau et sa conversation.
 */
export function useSeances(engine: BoardEngine | null, tutor: TutorView) {
  const [list, setList] = useState<SeanceInfo[]>([]);
  const [currentId, setCurrentId] = useState(newSeanceId);
  const [error, setError] = useState<string | null>(null);
  const meta = useRef({ id: currentId, createdAt: Date.now(), lastSignature: null as string | null });
  const latest = useRef({ engine, tutor });
  latest.current = { engine, tutor };

  const refresh = useCallback(async () => {
    try {
      setList(await listSeances());
    } catch {
      /* serveur indisponible : la liste reste telle quelle */
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Enregistre la séance courante si elle a changé ; `force` : même si le prof écrit encore. */
  const save = useCallback(async (force = false) => {
    const { engine: e, tutor: t } = latest.current;
    if (!e) return;
    const signature = saveDecision(t.messages, t.boardItems, force ? 0 : t.pendingDraws, meta.current.lastSignature);
    if (!signature) return;
    meta.current.lastSignature = signature;
    try {
      await saveSeance({
        id: meta.current.id,
        title: seanceTitle(t.messages, t.boardItems),
        createdAt: meta.current.createdAt,
        updatedAt: Date.now(),
        messages: t.messages,
        board: e.snapshot(),
      });
      setError(null);
      await refresh();
    } catch (err) {
      meta.current.lastSignature = null;
      setError(`Séance non enregistrée : ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [refresh]);

  useEffect(() => {
    const timer = setTimeout(() => void save(), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [tutor.messages, tutor.boardItems, tutor.pendingDraws, save]);

  const startNew = useCallback(async () => {
    const { engine: e, tutor: t } = latest.current;
    if (!e) return;
    await save(true);
    t.switchSeance([]);
    e.reset();
    const id = newSeanceId();
    meta.current = { id, createdAt: Date.now(), lastSignature: null };
    setCurrentId(id);
  }, [save]);

  const open = useCallback(async (id: string) => {
    const { engine: e, tutor: t } = latest.current;
    if (!e || id === meta.current.id) return;
    await save(true);
    try {
      const s = await loadSeance(id);
      t.switchSeance(s.messages);
      e.restore(s.board as BoardSnapshot);
      meta.current = { id: s.id, createdAt: s.createdAt, lastSignature: saveDecision(s.messages, e.items(), 0, null) };
      setCurrentId(s.id);
      setError(null);
    } catch (err) {
      setError(`Impossible d'ouvrir la séance : ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [save]);

  return { list, currentId, error, startNew, open };
}
