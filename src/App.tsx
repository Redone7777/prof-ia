import { useCallback, useEffect, useState } from "react";
import type { BoardEngine } from "./board/BoardEngine.ts";
import { DemoPage } from "./dev/DemoPage.tsx";
import { useTutor } from "./tutor/useTutor.ts";
import { Board } from "./ui/Board.tsx";
import { ControlBar } from "./ui/ControlBar.tsx";
import { Header } from "./ui/Header.tsx";
import { SeancesMenu } from "./ui/SeancesMenu.tsx";
import { KeysMenu } from "./ui/KeysMenu.tsx";
import { useSeances } from "./seances/useSeances.ts";
import { Sidebar } from "./ui/Sidebar.tsx";
import { Thinking } from "./ui/Thinking.tsx";

const params = new URLSearchParams(location.search);
/** Décalage de la synchro tableau/voix en ms (?sync=150 retarde les dessins). */
const SYNC_OFFSET_MS = Number(params.get("sync") ?? 0) || 0;

export default function App() {
  if (params.has("demo")) return <DemoPage />;
  return <TutorPage />;
}

function TutorPage() {
  const [engine, setEngine] = useState<BoardEngine | null>(null);
  const onEngine = useCallback((e: BoardEngine) => {
    setEngine(e);
    if (import.meta.env.DEV) (window as unknown as { __engine: BoardEngine }).__engine = e; // tests e2e sans Gemini
  }, []);
  const tutor = useTutor(engine, { syncOffsetMs: SYNC_OFFSET_MS });
  const [sceneVersion, setSceneVersion] = useState(0);
  const seances = useSeances(engine, tutor, sceneVersion);
  const { setSeance } = tutor;
  useEffect(() => setSeance(seances.currentId), [seances.currentId, setSeance]);
  const error = tutor.error ?? seances.error;

  return (
    <div className="app">
      <Header status={tutor.status} latencyMs={tutor.latencyMs} brain={tutor.brain}>
        <KeysMenu />
        <SeancesMenu list={seances.list} currentId={seances.currentId} onNew={() => void seances.startNew()} onOpen={(id) => void seances.open(id)} onDelete={(id) => void seances.remove(id)} />
      </Header>
      <main className="main">
        <div className="stage">
          <section className="board" aria-label="Tableau blanc">
            <Board onEngine={onEngine} onSceneChange={setSceneVersion} />
            {tutor.thinking && <Thinking className="thinking-board" />}
            {tutor.pendingDraws > 0 && (
              <div className="queue-chip">
                File de dessins : {tutor.pendingDraws} en attente de la voix
              </div>
            )}
            {error && (
              <div className="banner" role="alert">
                <span>{error}</span>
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
            busy={tutor.thinking || tutor.status === "preparing" || tutor.status === "explaining"}
            onStop={tutor.stop}
            level={tutor.level}
            onToggleMic={() => void tutor.toggleMic()}
            onSendText={(t) => void tutor.sendText(t)}
            onSendImage={(f, text) => void tutor.sendImage(f, text)}
          />
        </div>
        <Sidebar messages={tutor.messages} items={tutor.boardItems} thinking={tutor.thinking} onEdit={tutor.editMessage} />
      </main>
    </div>
  );
}
