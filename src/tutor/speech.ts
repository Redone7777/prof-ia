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

/** Phrases dites dès qu'une question écrite arrive, pendant que le cerveau prépare la suite. */
export const ACKS = ["Alors, voyons ça.", "Ok, prenons ça pas à pas.", "Alors, regardons ça de près.", "Voyons ça ensemble."];

const POLITE = new Set("merci salut bonjour bonsoir coucou hello revoir bientot bye ciao".split(" "));
const FILLER = new Set("beaucoup bien ok okay d accord super parfait top genial cool nickel au a plus tard demain c est tres trop clair bon gentil ca marche va non de ta part tout prof toi et en fait bah ben euh ah eh bonne journee soiree la prochaine".split(" "));

/** Seulement des politesses (« merci », « salut ») : la voix répond seule. Au moindre autre mot, c'est une question. */
export function isSmallTalk(text: string): boolean {
  const words = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.some((w) => POLITE.has(w)) && words.every((w) => POLITE.has(w) || FILLER.has(w));
}

const OPENER = /^(?:salut|bonjour|coucou|bien sûr|d['’]accord|ok|parfait|super|très bien|alors|avec plaisir|pas de (?:souci|problème)|(?:(?:très|super|excellente|bonne) )+question)\s*[!.,…:]+\s*/i;

/** Retire les formules d'accueil en tête de leçon : la voix vient déjà d'en dire une. */
export function dropOpener(say: string): string {
  let rest = say.trim();
  while (OPENER.test(rest)) rest = rest.replace(OPENER, "");
  if (!rest || rest === say.trim()) return say;
  return rest[0].toUpperCase() + rest.slice(1);
}
