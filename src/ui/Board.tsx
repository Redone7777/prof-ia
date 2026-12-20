import { convertToExcalidrawElements, Excalidraw } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { useEffect, useState } from "react";
import { BoardEngine } from "../board/BoardEngine.ts";
import { FONT } from "../board/render.ts";

let measureCtx: CanvasRenderingContext2D | null = null;
function measure(s: string, fontSize: number, font: number = FONT.Excalifont): number {
  measureCtx ??= document.createElement("canvas").getContext("2d")!;
  measureCtx.font = `${fontSize}px ${font === FONT.ComicShanns ? '"Comic Shanns"' : "Excalifont"}, Xiaolai, sans-serif`;
  return measureCtx.measureText(s).width;
}

async function loadBoardFonts() {
  const timeout = new Promise((r) => setTimeout(r, 3000));
  await Promise.race([Promise.all([document.fonts.load("20px Excalifont", "aé²"), document.fonts.load("20px \"Comic Shanns\"", "a")]), timeout]);
}

async function parseMermaid(definition: string) {
  const { parseMermaidToExcalidraw } = await import("@excalidraw/mermaid-to-excalidraw");
  return parseMermaidToExcalidraw(definition, { themeVariables: { fontSize: "20px" } });
}

export function Board({ onEngine }: { onEngine: (engine: BoardEngine) => void }) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);

  useEffect(() => {
    if (!api) return;
    let cancelled = false;
    // Les textes sont mesurés à leur création : la police manuscrite doit être chargée avant.
    void loadBoardFonts().then(() => {
      if (cancelled) return;
      const engine = new BoardEngine({ api, convert: convertToExcalidrawElements, parseMermaid, measure });
      // Moteur recréé sur un tableau déjà rempli (rechargement à chaud) : il retrouve les éléments dessinés.
      const elements = [...api.getSceneElements()];
      if (elements.length > 0) engine.restore({ elements, files: {}, items: [], part: 0, layout: { order: [], boxes: {} } });
      onEngine(engine);
    });
    return () => {
      cancelled = true;
    };
  }, [api, onEngine]);

  return (
    <div className="board-canvas">
      <Excalidraw
        excalidrawAPI={setApi}
        langCode="fr-FR"
        initialData={{ appState: { viewBackgroundColor: "#ffffff", currentItemFontFamily: FONT.Excalifont } }}
        UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false } }}
      />
    </div>
  );
}
