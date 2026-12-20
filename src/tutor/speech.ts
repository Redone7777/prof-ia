import { TOOL_DECLARATIONS } from "../../shared/tools.ts";

const TOOL_NAMES = TOOL_DECLARATIONS.map((t) => t.name).join("|");
/** Appel d'outil récité dans la voix : « *calls write_step* », « *Appel … * », « [draw_tree …] », « write_text(…) ». */
const PHANTOM = `\\*(?:[Aa]ppel(?:le|s)?|[Cc]alls?|[Oo]util|[Tt]ool)\\b[^*\\n]*\\*|\\*[^*\\n]*\\b(?:${TOOL_NAMES})\\b[^*\\n]*\\*|\\[[^\\]\\n]*\\b(?:${TOOL_NAMES})\\b[^\\]\\n]*\\]|\\b(?:calls? +)?(?:${TOOL_NAMES})\\([^)\\n]*\\)|\\bcalls? +(?:${TOOL_NAMES})\\b`;

/** Retire les appels récités du texte (anciennes séances, quand la voix avait les outils). */
export function stripPhantomCalls(text: string): string {
  return text.replace(new RegExp(`\\s*(?:${PHANTOM})\\s*`, "g"), (m, at: number) =>
    at === 0 || at + m.length === text.length ? "" : m.includes("\n") ? "\n\n" : " ");
}

/** L'élève a demandé au prof de se taire (« arrête », « stop », « attends »), sans rien demander d'autre. */
export function asksToStop(text: string): boolean {
  return /\b(arr[êe]te[sz]?|stop|attends|attendez|pause|tais-toi|chut)\b/i.test(text)
    && !/\?|\b(pas|comment|pourquoi|explique|reprends|continue|refais|montre|[ée]cris|dessine)\b/i.test(text);
}
