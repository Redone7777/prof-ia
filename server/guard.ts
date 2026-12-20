const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/**
 * La requête vient-elle de l'appli locale ? Refuse les autres sites ouverts dans le navigateur
 * (en-tête Origin étranger) et les noms d'hôte détournés (rebinding DNS).
 */
export function isLocalRequest(host: string | undefined, origin: string | undefined): boolean {
  if (!host || !LOCAL_HOST.test(host)) return false;
  if (origin === undefined) return true;
  try {
    return LOCAL_HOST.test(new URL(origin).host);
  } catch {
    return false;
  }
}
