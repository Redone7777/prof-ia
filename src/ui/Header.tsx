import type { ReactNode } from "react";
import type { TutorStatus } from "../tutor/useTutor.ts";

const STATUS: Record<TutorStatus, { label: string; tone: string }> = {
  idle: { label: "Prêt", tone: "neutral" },
  connecting: { label: "Connexion…", tone: "neutral" },
  listening: { label: "Je t'écoute", tone: "blue" },
  preparing: { label: "Le prof réfléchit…", tone: "blue" },
  explaining: { label: "Le prof explique", tone: "green" },
  interrupted: { label: "Interrompu", tone: "orange" },
  error: { label: "Déconnecté", tone: "red" },
};

export function Header({ status, latencyMs, brain = null, children }: { status: TutorStatus; latencyMs: number | null; brain?: string | null; children?: ReactNode }) {
  const s = STATUS[status];
  return (
    <header className="header">
      <div className="header-brand">
        <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
          <rect x="2" y="4" width="26" height="18" rx="3" fill="none" stroke="#16181D" strokeWidth="2" />
          <path d="M7 16 L12 10 L16 14 L22 8" fill="none" stroke="#2B59C3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10 26 H20" stroke="#16181D" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span className="header-title">Prof IA</span>
        <span className="header-sep" />
        <span className="header-sub">Ton prof particulier, à l'oral et au tableau</span>
      </div>
      <div className="header-meta">
        {children}
        <span className={`pill pill-${s.tone}`} data-testid="status" data-status={status} role="status">
          <span className="pill-dot" />
          {s.label}
        </span>
        {brain && <span className="chip" data-testid="brain" title="Le modèle qui a préparé la dernière réponse">Cerveau : {brain}</span>}
        {latencyMs !== null && <span className="chip">Latence {latencyMs} ms</span>}
      </div>
    </header>
  );
}
