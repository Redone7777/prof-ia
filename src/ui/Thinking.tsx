/** Montre que le prof prépare sa réponse. */
export function Thinking({ className }: { className: string }) {
  return (
    <div className={`thinking ${className}`}>
      <span className="thinking-dots" aria-hidden="true"><i /><i /><i /></span>
      Le prof réfléchit
    </div>
  );
}
