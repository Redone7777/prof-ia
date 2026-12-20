import { useEffect, useRef, useState } from "react";
import type { SeanceInfo } from "../../shared/seance.ts";
import { TrashIcon } from "./KeysMenu.tsx";

const DAY = 86_400_000;

/** « aujourd'hui 14:32 », « hier 09:10 », « 12 déc. 16:05 ». */
function when(t: number, now = Date.now()): string {
  const d = new Date(t);
  const hour = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  if (t >= startOfToday) return `aujourd'hui ${hour}`;
  if (t >= startOfToday - DAY) return `hier ${hour}`;
  return `${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} ${hour}`;
}

function BoardIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M7 12l3-3 2 2 4-4M9 20h6M12 16v4" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

interface Props {
  list: SeanceInfo[];
  currentId: string;
  onNew(): void;
  onOpen(id: string): void;
  onDelete(id: string): void;
}

/** Historique des séances de révision : nouvelle séance, rouvrir une séance passée ou la supprimer (après confirmation). */
export function SeancesMenu({ list, currentId, onNew, onOpen, onDelete }: Props) {
  const [open, setOpen] = useState(false);
  /** Séance dont la suppression attend une confirmation. */
  const [confirming, setConfirming] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setConfirming(null);
    if (!open) return;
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
  }, [open]);

  return (
    <div className="keys" ref={root}>
      <button type="button" className="keys-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <BoardIcon size={14} />
        Séances
        {list.length > 0 && <span className="keys-count seances-count">{list.length}</span>}
      </button>

      {open && (
        <div className="keys-panel" role="dialog" aria-label="Historique des séances">
          <header className="keys-head seances-head">
            <h2 title="Rouvre une séance pour retrouver son tableau et sa conversation. Enregistrées automatiquement (data/seances).">Séances</h2>
            <button type="button" className="seances-new" onClick={() => { setOpen(false); onNew(); }}>
              <PlusIcon />
              Nouvelle
            </button>
          </header>

          {list.length === 0 ? (
            <div className="keys-empty seances-empty">
              <BoardIcon size={20} />
              <span>Aucune séance pour l'instant.</span>
            </div>
          ) : (
            <ul className="keys-list seances-list">
              {list.map((s) => {
                const current = s.id === currentId;
                if (s.id === confirming) {
                  return (
                    <li key={s.id} className="seances-confirm">
                      <span className="keys-main">
                        <span className="seances-title">{s.title}</span>
                        <span className="seances-warning">Supprimer définitivement ?</span>
                      </span>
                      <button type="button" className="seances-cancel" autoFocus onClick={() => setConfirming(null)}>Annuler</button>
                      <button type="button" className="seances-delete" onClick={() => { setConfirming(null); onDelete(s.id); }}>Supprimer</button>
                    </li>
                  );
                }
                return (
                  <li key={s.id} className={current ? "seances-item current" : "seances-item"}>
                    <button
                      type="button"
                      className="seances-row"
                      aria-current={current ? "true" : undefined}
                      onClick={() => { setOpen(false); onOpen(s.id); }}
                    >
                      <span className="keys-icon keys-icon-ok"><BoardIcon /></span>
                      <span className="keys-main">
                        <span className="seances-title">{s.title}</span>
                        <span className="keys-source">{when(s.updatedAt)}</span>
                      </span>
                      {current && (
                        <span className="keys-badge keys-badge-ok">
                          <span className="keys-dot" />
                          En cours
                        </span>
                      )}
                    </button>
                    <button type="button" className="keys-remove" aria-label={`Supprimer la séance ${s.title}`} title="Supprimer" onClick={() => setConfirming(s.id)}>
                      <TrashIcon />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

        </div>
      )}
    </div>
  );
}
