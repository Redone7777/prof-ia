/** Relances automatiques au plus, par question de l'élève. */
export const MAX_AUTO_CONTINUE = 4;
/** Silence (après la fin de la voix) avant de relancer le prof. */
export const CONTINUE_AFTER_MS = 1000;

/** Message invisible envoyé au prof quand il s'arrête au milieu d'une explication. */
export const CONTINUE_PROMPT =
  "(Message automatique, pas de l'élève) Continue ton explication exactement là où tu t'es arrêté, sans répéter ni résumer, en continuant d'écrire au tableau. Si tout est vraiment terminé, pose seulement ta question finale à l'élève, en une phrase.";

/** Le tour du prof se termine par une question : il attend la réponse de l'élève. */
export function endsWithQuestion(text: string): boolean {
  return /\?$/.test(text.replace(/[\s"'»”’)\]…]+$/u, ""));
}

/** Le prof s'est arrêté sans question finale : son explication n'est pas finie, on le relance. */
export function shouldContinue(turnText: string, autoCount: number): boolean {
  return turnText.trim() !== "" && !endsWithQuestion(turnText) && autoCount < MAX_AUTO_CONTINUE;
}
