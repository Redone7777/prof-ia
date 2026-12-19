import { useCallback, useState } from "react";
import type { BoardEngine } from "./board/BoardEngine.ts";
import { DemoPage } from "./dev/DemoPage.tsx";
import { useTutor } from "./tutor/useTutor.ts";
import { Board } from "./ui/Board.tsx";
import { ControlBar } from "./ui/ControlBar.tsx";
import { Header } from "./ui/Header.tsx";
import { Sidebar } from "./ui/Sidebar.tsx";

const params = new URLSearchParams(location.search);
/** Décalage de la synchro tableau/voix en ms (?sync=150 retarde les dessins). */
const SYNC_OFFSET_MS = Number(params.get("sync") ?? 0) || 0;

export default function App() {
  if (params.has("demo")) return <DemoPage />;
  return <TutorPage />;
}

function TutorPage() {
  const [engine, setEngine] = useState<BoardEngine | null>(null);
  const onEngine = useCallback((e: BoardEngine) => setEngine(e), []);
  const tutor = useTutor(engine, { syncOffsetMs: SYNC_OFFSET_MS });

  return (
    <div className="app">
      <Header status={tutor.status} latencyMs={tutor.latencyMs} />
      <main className="main">
        <div className="stage">
          <section className="board" aria-label="Tableau blanc">
            <Board onEngine={onEngine} />
            {tutor.pendingDraws > 0 && (
              <div className="queue-chip">
                File de dessins : {tutor.pendingDraws} en attente de la voix
              </div>
            )}
            {tutor.error && (
              <div className="banner" role="alert">
                <span>{tutor.error}</span>
                {tutor.status === "error" && (
                  <button type="button" onClick={() => void tutor.reconnect()}>
                    Reconnecter
                  </button>
                )}
              </div>
            )}
          </section>
          <ControlBar
            status={tutor.status}
            micOn={tutor.micOn}
            level={tutor.level}
            onToggleMic={() => void tutor.toggleMic()}
            onSendText={(t) => void tutor.sendText(t)}
            onSendImage={(f) => void tutor.sendImage(f)}
          />
        </div>
        <Sidebar messages={tutor.messages} items={tutor.boardItems} />
      </main>
    </div>
  );
}
