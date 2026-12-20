/** Raison pour laquelle une clé Gemini doit être mise de côté. */
export type KeyFailure = "quota" | "credits" | "key";
export const KEY_FAILURES: readonly KeyFailure[] = ["quota", "credits", "key"];

/** État d'une clé tel que le navigateur le voit (jamais la clé elle-même). */
export interface KeyInfo {
  id: string;
  /** Fin de la clé, pour la reconnaître : « …a1b2 ». */
  hint: string;
  source: "env" | "app";
  status: "ok" | KeyFailure;
  /** Pour quota / crédits : moment où la clé sera réessayée (ms). */
  retryAt?: number;
}

/** Reconnaît, dans un message d'erreur de Gemini, ce qui impose de changer de clé. */
export function classifyKeyFailure(raw: string): KeyFailure | null {
  if (/credits? (are |is )?(depleted|exhausted)|prepayment|insufficient (funds|credit)/i.test(raw)) return "credits";
  if (/quota|RESOURCE_EXHAUSTED|\b429\b|rate.?limit/i.test(raw)) return "quota";
  if (/API key not valid|invalid api key|PERMISSION_DENIED|\b40[13]\b|unauthori[sz]ed/i.test(raw)) return "key";
  return null;
}
