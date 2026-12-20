/** Traduit les erreurs de Gemini en messages compréhensibles par l'élève. */
export function friendlyError(raw: string): string {
  if (/credits? (are |is )?(depleted|exhausted)|prepayment|insufficient (funds|credit)/i.test(raw)) {
    return "Crédits Gemini épuisés : recharge tes crédits prépayés dans Google AI Studio (aistudio.google.com/projects), puis clique sur Reconnecter.";
  }
  if (/quota|RESOURCE_EXHAUSTED|\b429\b|rate.?limit/i.test(raw)) {
    return "Quota Gemini épuisé : réessaie plus tard (le quota gratuit se recharge chaque jour) ou active la facturation sur ta clé dans Google AI Studio.";
  }
  if (/API key not valid|invalid api key|PERMISSION_DENIED|\b40[13]\b|unauthori[sz]ed/i.test(raw)) {
    return "Clé Gemini refusée : vérifie la variable GEMINI_API_KEY, puis relance le serveur.";
  }
  // Les messages bruts finissent souvent par un lien que la bannière coupe : on le retire.
  return raw.replace(/\s*(For more information[^]*|Voir\s*:)?\s*https?:\/\/\S*$/i, "").trim() || raw;
}
