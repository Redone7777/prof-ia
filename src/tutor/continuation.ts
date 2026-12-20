import { TOOL_DECLARATIONS } from "../../shared/tools.ts";

/** Relances automatiques au plus, par question de l'élève. */
export const MAX_AUTO_CONTINUE = 4;
/** Silence (après la fin de la voix) avant de relancer le prof. */
export const CONTINUE_AFTER_MS = 1000;
/** Après une interruption, on laisse à l'élève le temps de parler (sa transcription arrive en retard). */
export const CONTINUE_AFTER_INTERRUPT_MS = 6000;

/** Message invisible envoyé au prof quand il s'arrête au milieu d'une explication. */
export const CONTINUE_PROMPT =
  "(Message automatique, pas de l'élève) Continue ton explication exactement là où tu t'es arrêté, sans répéter ni résumer, en continuant d'écrire au tableau. Si tout est vraiment terminé, pose seulement ta question finale à l'élève, en une phrase.";

/** Message invisible envoyé quand le prof a énoncé des outils à l'oral sans les appeler : le tableau est resté vide. */
export const WRITE_PROMPT =
  "(Message automatique, pas de l'élève) Rien ne s'est écrit au tableau : tu as énoncé des outils à l'oral au lieu de les appeler. Fais maintenant les vrais appels de fonction, un par un, pour écrire les éléments que tu viens d'expliquer, avec une phrase courte pour chacun. Ne refais pas toute l'explication et ne t'excuse pas. Finis par ta question à l'élève.";

const TOOL_NAMES = TOOL_DECLARATIONS.map((t) => t.name).join("|");
/** Appel d'outil récité dans la voix : « *calls write_step* », « *Appel … pour générer la commande* », « [draw_tree …] », « write_text(…) ». */
const PHANTOM = `\\*(?:[Aa]ppel(?:le|s)?|[Cc]alls?|[Oo]util|[Tt]ool)\\b[^*\\n]*\\*|\\*[^*\\n]*\\b(?:${TOOL_NAMES})\\b[^*\\n]*\\*|\\[[^\\]\\n]*\\b(?:${TOOL_NAMES})\\b[^\\]\\n]*\\]|\\b(?:calls? +)?(?:${TOOL_NAMES})\\([^)\\n]*\\)|\\bcalls? +(?:${TOOL_NAMES})\\b`;

/** Nombre d'appels d'outils récités au lieu d'être faits. */
export function phantomCalls(text: string): number {
  return text.match(new RegExp(PHANTOM, "g"))?.length ?? 0;
}

/** Retire les appels récités du texte affiché et de l'historique redonné au prof (qui les imiterait). */
export function stripPhantomCalls(text: string): string {
  return text.replace(new RegExp(`\\s*(?:${PHANTOM})\\s*`, "g"), (m, at: number) =>
    at === 0 || at + m.length === text.length ? "" : m.includes("\n") ? "\n\n" : " ");
}

/** Le tour du prof se termine par une question : il attend la réponse de l'élève. */
export function endsWithQuestion(text: string): boolean {
  return /\?$/.test(text.replace(/[\s"'»”’)\]…]+$/u, ""));
}

/** L'élève a demandé au prof de se taire (« arrête », « stop », « attends »), sans rien demander d'autre. */
export function asksToStop(text: string): boolean {
  return /\b(arr[êe]te[sz]?|stop|attends|attendez|pause|tais-toi|chut)\b/i.test(text)
    && !/\?|\b(pas|comment|pourquoi|explique|reprends|continue|refais|montre|[ée]cris|dessine)\b/i.test(text);
}

/** Le prof s'est arrêté sans question finale : son explication n'est pas finie, on le relance. */
export function shouldContinue(turnText: string, autoCount: number): boolean {
  return turnText.trim() !== "" && !endsWithQuestion(turnText) && autoCount < MAX_AUTO_CONTINUE;
}

/** Message invisible à envoyer après un tour du prof, ou null s'il faut attendre l'élève. */
export function nextNudge(turn: { turnText: string; realCalls: number; autoCount: number; studentText: string }): string | null {
  if (turn.autoCount >= MAX_AUTO_CONTINUE || asksToStop(turn.studentText)) return null;
  if (phantomCalls(turn.turnText) > turn.realCalls) return WRITE_PROMPT;
  const silentDrawing = turn.turnText.trim() === "" && turn.realCalls > 0;
  return silentDrawing || shouldContinue(turn.turnText, turn.autoCount) ? CONTINUE_PROMPT : null;
}
