import { convertToExcalidrawElements, Excalidraw, exportToBlob } from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { useCallback, useEffect, useRef, useState } from "react";
import { BoardEngine } from "../board/BoardEngine.ts";
import { libraryItems } from "../board/library.ts";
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

/** Somme des versions : change dès qu'un élément est ajouté, modifié ou effacé. */
const versionOf = (elements: readonly { version: number }[]) => elements.reduce((sum, e) => sum + e.version, 0);
/** Excalidraw signale chaque mouvement de souris : on ne prévient l'appli qu'une fois le geste fini. */
const CHANGE_SETTLE_MS = 400;

/** Bibliothèques d'Excalidraw (interface, formulaires, personnages), dans le bouton « Bibliothèque ». */
const LIBRARY = libraryItems();

export function Board({ onEngine, onSceneChange }: { onEngine: (engine: BoardEngine) => void; onSceneChange?: (version: number) => void }) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const change = useRef({ version: 0, timer: 0 });
  const onChange = useCallback((elements: readonly { version: number }[]) => {
    const version = versionOf(elements);
    if (version === change.current.version) return;
    change.current.version = version;
    clearTimeout(change.current.timer);
    change.current.timer = window.setTimeout(() => onSceneChange?.(version), CHANGE_SETTLE_MS);
  }, [onSceneChange]);
  useEffect(() => () => clearTimeout(change.current.timer), []);

  useEffect(() => {
    if (!api) return;
    let cancelled = false;
    // Remplace (et n'ajoute pas) : en développement, React monte deux fois et la bibliothèque était en double.
    void api.updateLibrary({ libraryItems: LIBRARY as never, merge: false });
    // Les textes sont mesurés à leur création : la police manuscrite doit être chargée avant.
    void loadBoardFonts().then(() => {
      if (cancelled) return;
      const engine = new BoardEngine({
        api, convert: convertToExcalidrawElements, measure,
        exportImage: (elements, files) => exportToBlob({
          elements: elements as never, files: files as never, mimeType: "image/png", exportPadding: 24, maxWidthOrHeight: 1600,
          appState: { exportBackground: true, viewBackgroundColor: "#ffffff" },
        }),
      });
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
        onChange={onChange}
        langCode="fr-FR"
        initialData={{ appState: { viewBackgroundColor: "#ffffff", currentItemFontFamily: FONT.Excalifont } }}
        UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false, export: false, saveAsImage: false } }}
      />
    </div>
  );
}
