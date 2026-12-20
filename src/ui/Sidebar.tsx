import { useEffect, useRef } from "react";
import type { BoardItem } from "../board/types.ts";
import type { ChatMessage } from "../tutor/useTutor.ts";
import { Thinking } from "./Thinking.tsx";

export function Sidebar({ messages, items, thinking }: { messages: ChatMessage[]; items: BoardItem[]; thinking: boolean }) {
  const listRef = useRef<HTMLDivElement>(null);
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
            {m.text && <p>{m.text}</p>}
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
