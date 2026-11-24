export function Wordmark({ subtitle }: { subtitle?: string }) {
  return (
    <div className="wordmark">
      <span className="wordmark__tile" aria-hidden="true">{"{ }"}</span>
      <h1 className="wordmark__name">Zen JSON</h1>
      {subtitle ? <span className="wordmark__subtitle">{subtitle}</span> : null}
    </div>
  );
}
