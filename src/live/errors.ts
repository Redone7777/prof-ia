import { classifyKeyFailure, type KeyFailure } from "../../shared/keys.ts";

/** Nombre maximal de changements de clé automatiques d'affilée (sans échange réussi entre deux). */
export const MAX_KEY_SWITCHES = 5;

const KEY_MESSAGES: Record<KeyFailure, string> = {
  credits: "Crédits Gemini épuisés : recharge-les dans Google AI Studio (aistudio.google.com/projects) ou ajoute une autre clé (bouton Clés API).",
  quota: "Quota Gemini épuisé : réessaie plus tard (le quota gratuit se recharge chaque jour) ou ajoute une autre clé (bouton Clés API).",
  key: "Clé Gemini refusée : vérifie-la, ou retire-la et ajoute-en une autre (bouton Clés API).",
};

/** Traduit les erreurs de Gemini en messages compréhensibles par l'élève. */
export function friendlyError(raw: string): string {
  const failure = classifyKeyFailure(raw);
  if (failure) return KEY_MESSAGES[failure];
  // Les messages bruts finissent souvent par un lien que la bannière coupe : on le retire.
  return raw.replace(/\s*(For more information[^]*|Voir\s*:)?\s*https?:\/\/\S*$/i, "").trim() || raw;
}

/** Faut-il passer automatiquement à une autre clé après cette erreur ? Renvoie la raison, sinon null. */
export function keySwitchFor(reason: string, keyId: string | undefined, switchesSoFar: number): KeyFailure | null {
  if (!keyId || switchesSoFar >= MAX_KEY_SWITCHES) return null;
  return classifyKeyFailure(reason);
}
