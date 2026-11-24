import { useEffect, useMemo, useState } from "react";
import { Icon } from "../ui/icons";
import { Switch } from "../ui/Switch";
import { formatAge, formatSize, isValidJson, previewText } from "./historyLabels";
import type { HistoryEntry } from "./historyState";

export interface HistoryPanelProps {
  remember: boolean;
  entries: HistoryEntry[];
  unavailable: boolean;
  now: number;
  onRememberChange: (remember: boolean) => void;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

type PendingDeletion = "untick" | "clear";

/** Paste history (Figma "Popup / History panel"): replaces the editor area while open. */
export function HistoryPanel({
  remember,
  entries,
  unavailable,
  now,
  onRememberChange,
  onSelect,
  onRemove,
  onClearAll,
  onClose,
}: HistoryPanelProps) {
  const [pending, setPending] = useState<PendingDeletion | null>(null);

  useEffect(() => {
    if (entries.length === 0) setPending(null);
  }, [entries.length]);

  const rows = useMemo(
    () =>
      entries.map((entry) => ({
        entry,
        valid: isValidJson(entry.text),
        preview: previewText(entry.text, 90),
        size: formatSize(entry.text),
      })),
    [entries],
  );

  return (
    <section
      className="history-panel"
      role="dialog"
      aria-label="Paste history"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <header className="history-panel__header">
        <Icon name="history" />
        <h2 className="history-panel__title">Paste history</h2>
        <span className="toolbar__spacer" />
        <Switch
          label="Remember pastes"
          checked={remember}
          autoFocus
          onChange={(next) => {
            if (!next && entries.length > 0) setPending("untick");
            else onRememberChange(next);
          }}
        />
        <button className="icon-button" type="button" aria-label="Close paste history" title="Close (Esc)" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      {pending ? (
        <div
          className="history-panel__confirm"
          role="alertdialog"
          aria-labelledby="history-confirm-title"
          aria-describedby="history-confirm-detail"
        >
          <Icon name="alert" />
          <div className="history-panel__confirm-text">
            <p className="history-panel__confirm-title" id="history-confirm-title">
              {pending === "untick" ? "Turn off Remember pastes?" : "Delete all history?"}
            </p>
            <p id="history-confirm-detail">
              This deletes {entries.length} saved paste{entries.length === 1 ? "" : "s"} from this device.
            </p>
          </div>
          <div className="history-panel__confirm-actions">
            <button
              className="button button--quiet"
              type="button"
              autoFocus
              onClick={() => setPending(null)}
            >
              {pending === "untick" ? "Keep history" : "Cancel"}
            </button>
            <button
              className="button button--danger"
              type="button"
              onClick={() => {
                setPending(null);
                if (pending === "untick") onRememberChange(false);
                else onClearAll();
              }}
            >
              {pending === "untick" ? "Delete and turn off" : "Delete all"}
            </button>
          </div>
        </div>
      ) : null}
      {unavailable && (
        <p className="history-panel__error" role="alert">
          <Icon name="alert" /> History unavailable
        </p>
      )}
      <div className="history-panel__body">
        {!remember ? (
          <p className="history-panel__empty">
            Turn on Remember pastes to keep your last 10 pastes on this device. Nothing is saved while it is off.
          </p>
        ) : entries.length === 0 ? (
          <p className="history-panel__empty">No saved pastes yet. Paste JSON and it shows up here.</p>
        ) : (
          <ul className="history-list">
            {rows.map(({ entry, valid, preview, size }) => (
              <li className="history-list__item" key={entry.id}>
                <button className="history-list__open" type="button" onClick={() => onSelect(entry.id)}>
                  <span className="history-list__mark">
                    {valid ? null : (
                      <Icon name="alert" className="icon history-list__invalid" role="img" aria-label="Invalid JSON" aria-hidden={false} />
                    )}
                  </span>
                  <span className="history-list__preview">{preview}</span>
                  <span className="history-list__size">{size}</span>
                  <span className="history-list__age">{formatAge(entry.savedAt, now)}</span>
                </button>
                <button
                  className="icon-button history-list__remove"
                  type="button"
                  aria-label="Delete saved paste"
                  title="Delete saved paste"
                  onClick={() => onRemove(entry.id)}
                >
                  <Icon name="close" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <footer className="history-panel__footer">
        <p>Saved only on this device (IndexedDB), last 10 pastes. Turn off to delete them all.</p>
        {remember ? (
          <button
            className="button button--quiet"
            type="button"
            disabled={entries.length === 0}
            onClick={() => setPending("clear")}
          >
            Clear history
          </button>
        ) : null}
      </footer>
    </section>
  );
}
