import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type FormEvent } from "react";
import type { TutorStatus } from "../tutor/useTutor.ts";

/** Première image d'un presse-papiers ou d'un glisser-déposer. */
function imageFrom(data: DataTransfer | null): File | null {
  for (const f of Array.from(data?.files ?? [])) if (f.type.startsWith("image/")) return f;
  return null;
}

const BARS = [10, 18, 28, 16, 34, 22, 12, 26, 30, 14, 20, 8, 24, 18, 12, 6];

function hint(status: TutorStatus, micOn: boolean): string {
  switch (status) {
    case "explaining": return micOn ? "Le prof parle. Parle pour lui couper la parole." : "Le prof parle. Échap pour l'arrêter.";
    case "preparing": return "Le prof prépare son explication…";
    case "interrupted": return "Le prof s'arrête et efface ce qu'il allait dessiner.";
    case "listening": return micOn ? "Je t'écoute." : "Active le micro ou écris ta question.";
    case "connecting": return "Connexion au prof…";
    case "error": return "La session est coupée.";
    default: return "Conseil : utilise un casque pour éviter l'écho.";
  }
}

interface Props {
  status: TutorStatus;
  micOn: boolean;
  /** Le prof réfléchit ou parle : on peut l'arrêter. */
  busy: boolean;
  onStop: () => void;
  level: () => number;
  onToggleMic: () => void;
  onSendText: (text: string) => void;
  onSendImage: (file: File, text: string) => void;
}

export function ControlBar({ status, micOn, busy, onStop, level, onToggleMic, onSendText, onSendImage }: Props) {
  const [text, setText] = useState("");
  const [amp, setAmp] = useState(0);
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const attach = (file: File) => {
    setImage((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return { file, url: URL.createObjectURL(file) };
    });
    inputRef.current?.focus();
  };
  const detach = () => {
    setImage((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return null;
    });
    inputRef.current?.focus();
  };
  const onPaste = (e: ClipboardEvent) => {
    const f = imageFrom(e.clipboardData);
    if (f) {
      e.preventDefault();
      attach(f);
    }
  };
  const onDrop = (e: DragEvent) => {
    setDragging(false);
    const f = imageFrom(e.dataTransfer);
    if (f) {
      e.preventDefault();
      attach(f);
    }
  };

  useEffect(() => {
    let frame = 0;
    const loop = () => {
      setAmp(Math.round(level() * 20) / 20);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [level]);

  // Échap arrête le prof, sauf si la touche sert à fermer un menu ouvert ou à annuler une correction.
  useEffect(() => {
    if (!busy) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".keys-panel, .msg-editing")) onStop();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [busy, onStop]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (image) {
      onSendImage(image.file, text);
      URL.revokeObjectURL(image.url);
      setImage(null);
    } else if (text.trim()) {
      onSendText(text);
    } else return;
    setText("");
  };

  return (
    <div
      className={dragging ? "controls dragging" : "controls"}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.items).some((i) => i.type.startsWith("image/"))) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDragging(false)}
      onDrop={onDrop}
    >
      <button
        type="button"
        className={`mic mic-${micOn ? "on" : "off"} ${status === "interrupted" ? "mic-interrupted" : ""}`}
        aria-pressed={micOn}
        aria-label={micOn ? "Couper le micro" : "Activer le micro"}
        onClick={onToggleMic}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11 a7 7 0 0 0 14 0 M12 18 V21" />
          {!micOn && <path d="M4 3 L20 21" />}
        </svg>
      </button>
      <div className="voice">
        <div className={`wave wave-${status}`} aria-hidden="true">
          {BARS.map((h, i) => (
            <span key={i} style={{ height: amp > 0.02 ? Math.max(4, h * Math.min(1.4, 0.3 + amp * 1.6)) : 4 }} />
          ))}
        </div>
        <span className="voice-hint">{hint(status, micOn)}</span>
      </div>
      {busy && (
        <button type="button" className="stop" title="Arrêter le prof (Échap)" onClick={onStop}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect width="14" height="14" rx="3" fill="currentColor" /></svg>
          Arrêter
        </button>
      )}
      <form className="ask" onSubmit={submit}>
        <label htmlFor="question" className="sr-only">Écrire une question</label>
        <div className={image ? "ask-field has-image" : "ask-field"}>
          {image && (
            <span className="ask-thumb">
              <img src={image.url} alt="Image jointe" />
              <button type="button" className="ask-thumb-remove" aria-label="Retirer l'image" onClick={detach}>
                <svg width="10" height="10" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </span>
          )}
          <input
            ref={inputRef}
            id="question"
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={onPaste}
            placeholder={image ? "Ajoute ta question (facultatif) puis Envoyer" : "Écris une question, ou colle une image (Ctrl+V)"}
            autoComplete="off"
          />
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) attach(f);
            e.target.value = "";
          }}
        />
        <button type="button" className="icon-btn" aria-label="Joindre une image" title="Joindre une image" onClick={() => fileRef.current?.click()}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
            <path d="M4 8 H8 L10 5 H14 L16 8 H20 V19 H4 Z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
        </button>
        <button type="submit" className="send">Envoyer</button>
      </form>
    </div>
  );
}
