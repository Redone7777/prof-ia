import { useCallback, useState } from "react";
import type { BoardEngine } from "../board/BoardEngine.ts";
import { Board } from "../ui/Board.tsx";
import { DEMO_COMMANDS } from "./demo.ts";

export function DemoPage() {
  const [engine, setEngine] = useState<BoardEngine | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const onEngine = useCallback((e: BoardEngine) => {
    setEngine(e);
    (window as unknown as { __engine: BoardEngine }).__engine = e;
  }, []);

  const play = async () => {
    if (!engine) return;
    await engine.apply({ type: "clear_board" });
    for (const cmd of DEMO_COMMANDS) {
      const r = await engine.apply(cmd);
      setLog((l) => [...l, `${cmd.type} → ${r.ok ? "ok" : r.error}`]);
    }
  };

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <div style={{ padding: 8, display: "flex", gap: 12, alignItems: "center", fontFamily: "sans-serif" }}>
        <button type="button" onClick={play} disabled={!engine}>Jouer la démo</button>
        <span data-testid="demo-log">{log.join(" · ")}</span>
      </div>
      <div style={{ flex: 1, position: "relative" }}>
        <Board onEngine={onEngine} />
      </div>
    </div>
  );
}
