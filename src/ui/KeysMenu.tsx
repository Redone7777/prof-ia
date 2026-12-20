import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { KeyInfo } from "../../shared/keys.ts";
import { addKey, listKeys, removeKey } from "../keys/api.ts";

const time = (t: number) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

function statusLabel(k: KeyInfo): string {
  const retry = k.retryAt ? `, réessai à ${time(k.retryAt)}` : "";
  switch (k.status) {
    case "ok": return "active";
    case "quota": return `quota épuisé${retry}`;
    case "credits": return `crédits épuisés${retry}`;
    case "key": return "refusée";
  }
}

/** Clés API Gemini : plusieurs clés, l'appli passe automatiquement à la suivante quand l'une est épuisée. */
export function KeysMenu() {
  const [open, setOpen] = useState(false);
  const [keys, setKeys] = useState<KeyInfo[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      setKeys(await listKeys());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    void refresh();
    const close = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open, refresh]);

  const run = async (action: () => Promise<KeyInfo[]>) => {
    try {
      setKeys(await action());
      setError(null);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return false;
    }
  };

  const onAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (draft.trim() && (await run(() => addKey(draft)))) setDraft("");
  };

  const usable = keys.filter((k) => k.status === "ok").length;

  return (
    <div className="seances" ref={root}>
      <button type="button" className="seances-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Clés API
        <span className={usable === 0 ? "seances-count keys-none" : "seances-count"}>{usable}/{keys.length}</span>
      </button>
      {open && (
        <div className="seances-panel keys-panel" role="dialog" aria-label="Clés API Gemini">
          <p className="keys-help">
            Ajoute plusieurs clés : quand l'une est épuisée (quota, crédits) ou refusée, l'appli passe toute seule à la suivante.
          </p>
          {keys.length === 0 ? (
            <p className="seances-empty">Aucune clé pour l'instant.</p>
          ) : (
            <ul className="keys-list">
              {keys.map((k) => (
                <li key={k.id} className="keys-item">
                  <span className="keys-hint">{k.hint}</span>
                  <span className={`keys-status keys-${k.status}`}>{statusLabel(k)}</span>
                  {k.source === "env" ? (
                    <span className="keys-source" title="Définie dans une variable d'environnement">variable d'env.</span>
                  ) : (
                    <button type="button" className="keys-remove" aria-label={`Retirer la clé ${k.hint}`} onClick={() => void run(() => removeKey(k.id))}>
                      Retirer
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <form className="keys-add" onSubmit={(e) => void onAdd(e)}>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              placeholder="Coller une clé API Gemini"
              aria-label="Nouvelle clé API Gemini"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit" disabled={!draft.trim()}>Ajouter</button>
          </form>
          {error && <p className="keys-error" role="alert">{error}</p>}
          <p className="keys-note">Les clés restent sur ton ordinateur (data/keys.json) : l'appli n'en affiche que la fin.</p>
        </div>
      )}
    </div>
  );
}
