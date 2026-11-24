import { describeJsonError, summarizeJsonError, type JsonErrorDescription } from "../json/describeJsonError";
import type { JsonDocumentState } from "../json/documentState";
import { formatJsonPath, type JsonPathSegment } from "../json/jsonPath";
import { Icon } from "../ui/icons";

export type DocumentStatus =
  | { kind: "empty" }
  | { kind: "edited" }
  | { kind: "valid" }
  | { kind: "invalid"; error: JsonErrorDescription };

export function documentStatus(document: JsonDocumentState): DocumentStatus {
  if (document.error) return { kind: "invalid", error: describeJsonError(document.error, document.original) };
  if (document.original.trim() === "") return { kind: "empty" };
  return document.formatted !== null ? { kind: "valid" } : { kind: "edited" };
}

export interface StatusBarProps {
  status: DocumentStatus;
  /** Size of the visible text in bytes. */
  size: number;
  path: JsonPathSegment[] | null;
  /** "match 3/12" when the path is the current find match. */
  match?: { index: number; total: number };
  onCopyPath: (path: string) => void;
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function StatusText({ status }: { status: DocumentStatus }) {
  if (status.kind === "invalid") {
    const summary = summarizeJsonError(status.error);
    return (
      <span className="status-bar__state" data-kind="invalid" title={status.error.message}>
        <Icon name="alert" />
        <span className="visually-hidden">Invalid JSON</span>
        <span className="status-bar__detail">{summary}</span>
      </span>
    );
  }
  const labels = { empty: "Paste JSON to start", edited: "Edited · switch view to re-check", valid: "Valid JSON" };
  return (
    <span className="status-bar__state" data-kind={status.kind}>
      {status.kind === "valid" ? <Icon name="check" /> : null}
      {labels[status.kind]}
    </span>
  );
}

/** Bottom bar of a document: validity, size and the JSON path of the cursor or current match. */
export function StatusBar({ status, size, path, match, onCopyPath }: StatusBarProps) {
  const pathText = path && path.length > 0 ? formatJsonPath(path) : null;
  return (
    <footer className="status-bar" role="status">
      <StatusText status={status} />
      {status.kind !== "empty" ? (
        <span className="status-bar__size">{formatSize(size)}</span>
      ) : null}
      {pathText && status.kind !== "invalid" ? (
        <button
          className="path-chip"
          data-match={match ? true : undefined}
          type="button"
          title="Copy path"
          aria-label={`Copy path ${pathText}`}
          onClick={() => onCopyPath(pathText)}
        >
          {match ? <span className="path-chip__match">match {match.index + 1}/{match.total}</span> : null}
          <span className="path-chip__path">{pathText}</span>
          <Icon name="copy" />
        </button>
      ) : null}
    </footer>
  );
}
