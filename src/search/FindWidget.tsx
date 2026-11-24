import { useEffect, useRef, type KeyboardEvent } from "react";
import { CaseIcon, Icon } from "../ui/icons";
import type { FindScope } from "./findMatches";
import {
  closeFind, cycleFindScope, setFindQuery, setFindScope, stepFindMatch, toggleFindOption, type FindState,
} from "./findState";
import type { DocumentFind } from "./useDocumentFind";

export interface FindWidgetProps {
  /** Names the widget for screen readers, e.g. "Pane 1". */
  label: string;
  doc: DocumentFind;
  onClose: () => void;
}

const SCOPE_LABELS: Record<FindScope, string> = { all: "All", keys: "Keys", values: "Values" };

/** VS Code-style find widget floating at the top-right of the editor. */
export function FindWidget({ label, doc, onClose }: FindWidgetProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { find, setFind, result, matchCount, current, filtering, focusToken } = doc;
  const update = (next: (state: FindState) => FindState) => setFind(next);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [focusToken]);

  const step = (direction: 1 | -1) => update((state) => stepFindMatch(state, direction, matchCount));
  const close = () => {
    update(closeFind);
    onClose();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Enter" || event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (event.target !== inputRef.current) return;
      event.preventDefault();
      step(event.key === "ArrowUp" || (event.key === "Enter" && event.shiftKey) ? -1 : 1);
    } else if (event.altKey && !event.metaKey && !event.ctrlKey) {
      // event.code: Option+C on macOS produces "ç" in event.key.
      const action = { KeyC: "caseSensitive", KeyR: "regex", KeyM: "onlyMatching", KeyH: "showContext" }[event.code];
      if (action) {
        event.preventDefault();
        update((state) => toggleFindOption(state, action as "caseSensitive"));
      } else if (event.code === "KeyS") {
        event.preventDefault();
        update(cycleFindScope);
      }
    }
  };

  const invalid = result.status === "invalid";
  const noResults = result.status === "ok" && matchCount === 0;
  const counter = result.status !== "ok" ? ""
    : matchCount === 0 ? "No results"
    : `${current + 1} / ${matchCount}${result.truncated ? "+" : ""}`;

  return (
    <div className="find-widget" role="search" aria-label={`Find in ${label}`} onKeyDown={onKeyDown}>
      <div className="find-widget__row">
        <Icon name="search" className="icon find-widget__glyph" />
        <div className="find-widget__field" data-error={invalid || noResults || undefined}>
          <input
            ref={inputRef}
            className="find-widget__input"
            type="text"
            spellCheck={false}
            autoComplete="off"
            aria-label="Find"
            aria-invalid={invalid || undefined}
            placeholder="Find"
            value={find.query}
            onChange={(event) => {
              const query = event.currentTarget.value;
              update((state) => setFindQuery(state, query));
            }}
          />
          <button
            className="find-toggle"
            type="button"
            aria-pressed={find.caseSensitive}
            aria-label="Match case"
            title="Match case (⌥C)"
            onClick={() => update((state) => toggleFindOption(state, "caseSensitive"))}
          >
            <CaseIcon />
          </button>
          <button
            className="find-toggle"
            type="button"
            aria-pressed={find.regex}
            aria-label="Use regular expression"
            title="Use regular expression (⌥R)"
            onClick={() => update((state) => toggleFindOption(state, "regex"))}
          >
            <span className="icon icon--text" aria-hidden="true">.*</span>
          </button>
        </div>
        <select
          className="find-widget__scope"
          aria-label="Search in"
          title="Search in (⌥S)"
          value={find.scope}
          onChange={(event) => {
            const scope = event.currentTarget.value as FindScope;
            update((state) => setFindScope(state, scope));
          }}
        >
          {(Object.keys(SCOPE_LABELS) as FindScope[]).map((scope) => (
            <option key={scope} value={scope}>{SCOPE_LABELS[scope]}</option>
          ))}
        </select>
        <span className="find-widget__count" role="status" aria-live="polite" data-empty={noResults || undefined}>
          {counter}
        </span>
        <button className="icon-button" type="button" aria-label="Previous match" title="Previous match (⇧Enter)"
          disabled={matchCount === 0} onClick={() => step(-1)}>
          <Icon name="chevronUp" />
        </button>
        <button className="icon-button" type="button" aria-label="Next match" title="Next match (Enter)"
          disabled={matchCount === 0} onClick={() => step(1)}>
          <Icon name="chevronDown" />
        </button>
        <span className="find-widget__divider" aria-hidden="true" />
        <button
          className="icon-button"
          type="button"
          aria-pressed={find.onlyMatching}
          aria-label="Only matching"
          title="Show only matching (⌥M)"
          onClick={() => update((state) => toggleFindOption(state, "onlyMatching"))}
        >
          <Icon name="filter" />
        </button>
        {find.onlyMatching ? (
          <button
            className="icon-button"
            type="button"
            aria-pressed={!find.showContext}
            aria-label="Hide context fields"
            title={find.showContext ? "Hide the matching records' other fields (⌥H)" : "Show the matching records' other fields (⌥H)"}
            onClick={() => update((state) => toggleFindOption(state, "showContext"))}
          >
            <Icon name={find.showContext ? "eye" : "eyeOff"} />
          </button>
        ) : null}
        <button className="icon-button" type="button" aria-label="Close find" title="Close (Esc)" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      {invalid ? (
        <div className="find-widget__error" role="alert">
          <Icon name="alert" /> Invalid regular expression: {result.message}
        </div>
      ) : null}
      {filtering ? (
        <div className="find-widget__banner">
          Showing {matchCount} {matchCount === 1 ? "match" : "matches"} · read-only
          <button className="link-button" type="button" onClick={() => update((state) => toggleFindOption(state, "onlyMatching"))}>
            Show all
          </button>
        </div>
      ) : null}
      {find.onlyMatching && doc.filter.status === "invalid" ? (
        <div className="find-widget__banner">Fix the JSON to show only matching parts.</div>
      ) : null}
    </div>
  );
}
