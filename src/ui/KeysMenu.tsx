import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { KeyInfo } from "../../shared/keys.ts";
import { addKey, listKeys, removeKey } from "../keys/api.ts";

const time = (t: number) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

const STATUS: Record<KeyInfo["status"], { label: string; tone: string }> = {
  ok: { label: "Active", tone: "ok" },
  quota: { label: "Quota épuisé", tone: "warn" },
  credits: { label: "Crédits épuisés", tone: "warn" },
  key: { label: "Refusée", tone: "bad" },
};

function KeyIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="7.5" cy="15.5" r="4.5" />
      <path d="M10.7 12.3 20 3M16 7l3 3M14 9l2 2" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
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
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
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
    <div className="keys" ref={root}>
      <button type="button" className="keys-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <KeyIcon size={14} />
        Clés API
        <span className={`keys-count ${usable === 0 ? "keys-count-bad" : "keys-count-ok"}`}>
          {usable}/{keys.length}
        </span>
      </button>

      {open && (
        <div className="keys-panel" role="dialog" aria-label="Clés API Gemini">
          <header className="keys-head">
            <h2>Clés API Gemini</h2>
            <p>Si une clé est épuisée ou refusée, l'appli passe toute seule à la suivante.</p>
          </header>

          {keys.length === 0 ? (
            <div className="keys-empty">
              <KeyIcon size={20} />
              <span>Aucune clé pour l'instant : ajoute ta première clé ci-dessous.</span>
            </div>
          ) : (
            <ul className="keys-list">
              {keys.map((k) => {
                const s = STATUS[k.status];
                return (
                  <li key={k.id} className="keys-row">
                    <span className={`keys-icon keys-icon-${s.tone}`}><KeyIcon /></span>
                    <span className="keys-main">
                      <span className="keys-hint">•••• {k.hint.replace("…", "")}</span>
                      <span className="keys-source">
                        {k.source === "env" ? "Variable d'environnement" : "Ajoutée dans l'appli"}
                        {k.retryAt ? ` · réessai à ${time(k.retryAt)}` : ""}
                      </span>
                    </span>
                    <span className={`keys-badge keys-badge-${s.tone}`}>
                      <span className="keys-dot" />
                      {s.label}
                    </span>
                    {k.source === "app" ? (
                      <button type="button" className="keys-remove" aria-label={`Retirer la clé ${k.hint}`} title="Retirer" onClick={() => void run(() => removeKey(k.id))}>
                        <TrashIcon />
                      </button>
                    ) : (
                      <span className="keys-remove-placeholder" aria-hidden="true" />
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <form className="keys-add" onSubmit={(e) => void onAdd(e)}>
            <label htmlFor="new-key">Ajouter une clé</label>
            <div className="keys-add-row">
              <input
                id="new-key"
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder="Colle ta clé ici"
                aria-label="Nouvelle clé API Gemini"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" disabled={!draft.trim()}>Ajouter</button>
            </div>
            {error && <p className="keys-error" role="alert">{error}</p>}
          </form>

          <footer className="keys-foot">
            <LockIcon />
            <span>Stockées sur ton ordinateur (data/keys.json). Seule la fin de chaque clé est affichée.</span>
          </footer>
        </div>
      )}
    </div>
  );
}
