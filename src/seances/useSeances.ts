import { useCallback, useEffect, useRef, useState } from "react";
import type { BoardEngine, BoardSnapshot } from "../board/BoardEngine.ts";
import type { BoardItem } from "../board/types.ts";
import type { ChatMessage } from "../tutor/transcript.ts";
import type { SeanceInfo } from "../../shared/seance.ts";
import { deleteSeance, listSeances, loadSeance, newSeanceId, saveDecision, saveSeance, seanceTitle } from "./seance.ts";

/** Délai d'enregistrement automatique après le dernier changement (ms). */
const AUTOSAVE_MS = 1500;

interface TutorView {
  messages: ChatMessage[];
  boardItems: BoardItem[];
  pendingDraws: number;
  switchSeance(messages: ChatMessage[]): void;
}

/** Version du tableau : change à chaque dessin, du prof ou de l'élève. */
export type SceneVersion = number;

/**
 * Séances de révision : la séance courante s'enregistre toute seule ; on peut en commencer
 * une nouvelle (tableau vierge) ou rouvrir une ancienne avec son tableau et sa conversation.
 */
export function useSeances(engine: BoardEngine | null, tutor: TutorView, sceneVersion: SceneVersion) {
  const [list, setList] = useState<SeanceInfo[]>([]);
  const [currentId, setCurrentId] = useState(newSeanceId);
  const [error, setError] = useState<string | null>(null);
  const meta = useRef({ id: currentId, createdAt: Date.now(), lastSignature: null as string | null });
  /** Enregistrement en cours, et séance en train d'être supprimée : l'un ne doit pas faire revenir l'autre. */
  const saving = useRef<Promise<void>>(Promise.resolve());
  const removing = useRef<string | null>(null);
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
    if (!e || removing.current === meta.current.id) return;
    const signature = saveDecision(t.messages, t.boardItems, force ? 0 : t.pendingDraws, meta.current.lastSignature, e.versions());
    if (!signature) return;
    meta.current.lastSignature = signature;
    try {
      const sent = saveSeance({
        id: meta.current.id,
        title: seanceTitle(t.messages, t.boardItems),
        createdAt: meta.current.createdAt,
        updatedAt: Date.now(),
        messages: t.messages,
        board: e.snapshot(),
      });
      saving.current = Promise.allSettled([saving.current, sent]).then(() => undefined);
      await sent;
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
  }, [tutor.messages, tutor.boardItems, tutor.pendingDraws, sceneVersion, save]);

  // Onglet fermé ou caché : on enregistre tout de suite, sans attendre le délai.
  useEffect(() => {
    const now = () => { if (document.visibilityState === "hidden") void save(true); };
    document.addEventListener("visibilitychange", now);
    return () => document.removeEventListener("visibilitychange", now);
  }, [save]);

  /** Tableau vierge et conversation vide, sous un nouvel id. */
  const blank = useCallback(() => {
    const { engine: e, tutor: t } = latest.current;
    t.switchSeance([]);
    e?.reset();
    const id = newSeanceId();
    meta.current = { id, createdAt: Date.now(), lastSignature: null };
    setCurrentId(id);
  }, []);

  const startNew = useCallback(async () => {
    if (!latest.current.engine) return;
    await save(true);
    blank();
  }, [save, blank]);

  /** Supprime une séance pour de bon ; si c'est celle qui est ouverte, on repart d'un tableau vierge. */
  const remove = useCallback(async (id: string) => {
    if (removing.current) return;
    removing.current = id;
    try {
      await saving.current;
      await deleteSeance(id);
      if (meta.current.id === id) blank();
      setError(null);
    } catch (err) {
      setError(`Séance non supprimée : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      removing.current = null;
    }
    await refresh();
    await save(); // rattrape un enregistrement sauté pendant la suppression
  }, [blank, refresh, save]);

  const open = useCallback(async (id: string) => {
    const { engine: e, tutor: t } = latest.current;
    if (!e || id === meta.current.id) return;
    await save(true);
    try {
      const s = await loadSeance(id);
      t.switchSeance(s.messages);
      e.restore(s.board as BoardSnapshot);
      meta.current = { id: s.id, createdAt: s.createdAt, lastSignature: saveDecision(s.messages, e.items(), 0, null, e.versions()) };
      setCurrentId(s.id);
      setError(null);
    } catch (err) {
      setError(`Impossible d'ouvrir la séance : ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [save]);

  return { list, currentId, error, startNew, open, remove };
}
