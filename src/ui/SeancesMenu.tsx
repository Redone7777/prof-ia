import { useEffect, useRef, useState } from "react";
import type { SeanceInfo } from "../../shared/seance.ts";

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

function SaveIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-6h8v6" />
    </svg>
  );
}

interface Props {
  list: SeanceInfo[];
  currentId: string;
  onNew(): void;
  onOpen(id: string): void;
}

/** Historique des séances de révision : nouvelle séance, ou rouvrir une séance passée. */
export function SeancesMenu({ list, currentId, onNew, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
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
            <div>
              <h2>Séances de révision</h2>
              <p>Rouvre une séance pour retrouver son tableau et sa conversation.</p>
            </div>
            <button type="button" className="seances-new" onClick={() => { setOpen(false); onNew(); }}>
              <PlusIcon />
              Nouvelle
            </button>
          </header>

          {list.length === 0 ? (
            <div className="keys-empty seances-empty">
              <BoardIcon size={20} />
              <span>Aucune séance enregistrée pour l'instant. Pose une question : la séance s'enregistre toute seule.</span>
            </div>
          ) : (
            <ul className="keys-list seances-list">
              {list.map((s) => {
                const current = s.id === currentId;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      className={current ? "seances-row current" : "seances-row"}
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
                  </li>
                );
              })}
            </ul>
          )}

          <footer className="keys-foot">
            <SaveIcon />
            <span>Enregistrées automatiquement sur ton ordinateur (data/seances).</span>
          </footer>
        </div>
      )}
    </div>
  );
}
