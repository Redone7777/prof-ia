import { useCallback, useState } from "react";
import type { BoardEngine } from "./board/BoardEngine.ts";
import { DemoPage } from "./dev/DemoPage.tsx";
import { useTutor } from "./tutor/useTutor.ts";
import { Board } from "./ui/Board.tsx";

export default function App() {
  if (new URLSearchParams(location.search).has("demo")) return <DemoPage />;
  return <TutorPage />;
}

function TutorPage() {
  const [engine, setEngine] = useState<BoardEngine | null>(null);
  const onEngine = useCallback((e: BoardEngine) => setEngine(e), []);
  const tutor = useTutor(engine);
  const [text, setText] = useState("");
  return (
    <div style={{ height: "100vh", display: "flex", fontFamily: "sans-serif" }}>
      <div style={{ flex: 1, position: "relative" }}>
        <Board onEngine={onEngine} />
      </div>
      <div style={{ width: 360, padding: 12, display: "flex", flexDirection: "column", gap: 8, overflow: "auto" }}>
        <div data-testid="status">{tutor.status} · {tutor.latencyMs ?? "-"} ms · file {tutor.pendingDraws}</div>
        {tutor.error && <div data-testid="error">{tutor.error}</div>}
        <button type="button" onClick={tutor.toggleMic}>{tutor.micOn ? "Couper le micro" : "Micro"}</button>
        <form onSubmit={(e) => { e.preventDefault(); void tutor.sendText(text); setText(""); }}>
          <input aria-label="Question" value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit">Envoyer</button>
        </form>
        <div data-testid="messages">{tutor.messages.map((m, i) => <p key={i}><b>{m.role}{m.interrupted ? " (interruption)" : ""}</b> {m.text}</p>)}</div>
        <div data-testid="items">{tutor.boardItems.map((i) => <div key={i.id}>{i.id} · {i.summary}</div>)}</div>
      </div>
    </div>
  );
}
