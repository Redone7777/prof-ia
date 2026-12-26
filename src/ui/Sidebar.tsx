import { useEffect, useRef, useState } from "react";
import type { BoardItem } from "../board/types.ts";
import type { ChatMessage } from "../tutor/useTutor.ts";
import { Thinking } from "./Thinking.tsx";

export function Sidebar({ messages, items, thinking, onEdit }: { messages: ChatMessage[]; items: BoardItem[]; thinking: boolean; onEdit?: (index: number, text: string) => void }) {
  const listRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState<number | null>(null);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, thinking]);

  return (
    <aside className="sidebar" aria-label="Conversation">
      <div className="sidebar-head">
        <h1>Conversation</h1>
        <span>Transcription de la voix</span>
      </div>
      <div className="messages" ref={listRef} data-testid="messages">
        {messages.length === 0 && <p className="empty">Pose une question à l'oral ou à l'écrit, ou colle l'image d'un énoncé.</p>}
        {messages.map((m, i) => (
          <div key={i} className={`msg msg-${m.role}`}>
            {m.interrupted && <span className="msg-tag">Interruption</span>}
            {m.image && <img className="msg-image" src={m.image} alt="Image envoyée" />}
            {editing === i && onEdit ? (
              <EditBox text={m.text} onCancel={() => setEditing(null)} onSend={(t) => { setEditing(null); onEdit(i, t); }} />
            ) : (
              m.text && <p>{m.text}</p>
            )}
            {onEdit && m.role === "user" && !m.image && editing !== i && (
              <button type="button" className="msg-edit" onClick={() => setEditing(i)} aria-label="Corriger ce message" title="Corriger ce message">
                <PencilIcon />
              </button>
            )}
          </div>
        ))}
        {thinking && <Thinking className="thinking-chat" />}
      </div>
      <div className="board-state" data-testid="items">
        <h2>Ce que le prof voit du tableau</h2>
        {items.length === 0 ? (
          <p className="empty">Tableau vide.</p>
        ) : (
          <ul>
            {items.map((i) => (
              <li key={i.id} className={/ · (entouré|souligné|pointé|surligné)$/.test(i.summary) ? "marked" : undefined}>
                <b>{i.id}</b> · {i.summary}
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

/** Correction d'un message : Entrée envoie, Échap annule. */
function EditBox({ text, onSend, onCancel }: { text: string; onSend: (text: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(text);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  }, []);
  const send = () => (draft.trim() && draft.trim() !== text ? onSend(draft) : onCancel());
  return (
    <div className="msg-editing">
      <textarea
        ref={ref}
        value={draft}
        rows={Math.min(6, Math.max(2, Math.ceil(draft.length / 32)))}
        aria-label="Message corrigé"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          // Échap ne doit pas arrêter le prof : on annule seulement la correction.
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancel(); }
          else if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
        }}
      />
      <div className="msg-editing-actions">
        <button type="button" className="msg-cancel" onClick={onCancel}>Annuler</button>
        <button type="button" className="msg-send" onClick={send}>Envoyer</button>
      </div>
    </div>
  );
}

function PencilIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}
