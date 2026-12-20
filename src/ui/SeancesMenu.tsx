import { useEffect, useRef, useState } from "react";
import type { SeanceInfo } from "../../shared/seance.ts";

const when = (t: number) =>
  new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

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
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div className="seances" ref={root}>
      <button type="button" className="seances-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Séances{list.length > 0 && <span className="seances-count">{list.length}</span>}
      </button>
      {open && (
        <div className="seances-panel" role="menu" aria-label="Historique des séances">
          <button type="button" className="seances-new" role="menuitem" onClick={() => { setOpen(false); onNew(); }}>
            + Nouvelle séance
          </button>
          {list.length === 0 ? (
            <p className="seances-empty">Aucune séance enregistrée pour l'instant.</p>
          ) : (
            <ul>
              {list.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    role="menuitem"
                    className={s.id === currentId ? "seances-item current" : "seances-item"}
                    aria-current={s.id === currentId ? "true" : undefined}
                    onClick={() => { setOpen(false); onOpen(s.id); }}
                  >
                    <span className="seances-title">{s.title}</span>
                    <span className="seances-date">{s.id === currentId ? "en cours" : when(s.updatedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
