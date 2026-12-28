import { useEffect, useRef, type KeyboardEvent } from "react";
import { CaseIcon, Icon } from "../ui/icons";
import type { FindScope } from "./findMatches";
import {
  closeFind, cycleFindScope, setFindQuery, setFindScope, setInnerQuery, stepFindMatch, stepInnerMatch, toggleFindOption,
  setReplacement, toggleInnerOption, toggleReplace, type FindState,
} from "./findState";
import type { DocumentFind } from "./useDocumentFind";

export interface FindWidgetProps {
  /** Names the widget for screen readers, e.g. "Pane 1". */
  label: string;
  doc: DocumentFind;
  onClose: () => void;
  /** Replaces the current match, or every match. */
  onReplace: (which: "current" | "all") => void;
}

const SCOPE_LABELS: Record<FindScope, string> = { all: "All", keys: "Keys", values: "Values" };

/** VS Code-style find widget floating at the top-right of the editor. */
export function FindWidget({ label, doc, onClose, onReplace }: FindWidgetProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { find, setFind, result, matchCount, current, filtering, focusToken } = doc;
  const update = (next: (state: FindState) => FindState) => setFind(next);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [focusToken]);

  const innerRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const { innerResult, innerCount, innerCurrent } = doc;
  const stepInner = (direction: 1 | -1) => update((state) => stepInnerMatch(state, direction, innerCount));

  const step = (direction: 1 | -1) => update((state) => stepFindMatch(state, direction, matchCount));
  const close = () => {
    update(closeFind);
    onClose();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Enter" && event.target === replaceRef.current) {
      event.preventDefault();
      if (canReplace) onReplace(event.altKey || event.metaKey || event.ctrlKey ? "all" : "current");
    } else if (event.key === "Enter" || event.key === "ArrowDown" || event.key === "ArrowUp") {
      const inner = event.target === innerRef.current;
      if (event.target !== inputRef.current && !inner) return;
      event.preventDefault();
      const direction = event.key === "ArrowUp" || (event.key === "Enter" && event.shiftKey) ? -1 : 1;
      if (inner) stepInner(direction);
      else step(direction);
    } else if (event.altKey && !event.metaKey && !event.ctrlKey) {
      // event.code: Option+C on macOS produces "ç" in event.key.
      const action = { KeyC: "caseSensitive", KeyR: "regex", KeyM: "onlyMatching", KeyH: "showContext" }[event.code];
      if (event.code === "KeyE") {
        event.preventDefault();
        update(toggleReplace);
        return;
      }
      if (action) {
        event.preventDefault();
        update((state) => toggleFindOption(state, action as "caseSensitive"));
      } else if (event.code === "KeyS") {
        event.preventDefault();
        update(cycleFindScope);
      }
    }
  };

  const showReplace = find.replaceOpen && !filtering;
  const canReplace = showReplace && result.status === "ok" && matchCount > 0;
  const tooMany = result.status === "ok" && result.truncated;

  const invalid = result.status === "invalid";
  const noResults = result.status === "ok" && matchCount === 0;
  const counter = result.status !== "ok" ? ""
    : matchCount === 0 ? "No results"
    : `${current + 1} / ${matchCount}${result.truncated ? "+" : ""}`;

  const innerInvalid = innerResult.status === "invalid";
  const innerEmpty = innerResult.status === "ok" && innerCount === 0;
  const innerCounter = innerResult.status !== "ok" ? ""
    : innerCount === 0 ? "No results"
    : `${innerCurrent + 1} / ${innerCount}${innerResult.truncated ? "+" : ""}`;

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
          aria-pressed={find.replaceOpen}
          aria-label="Toggle replace"
          title="Replace (⌥E)"
          onClick={() => update(toggleReplace)}
        >
          <Icon name="replace" />
        </button>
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
      {showReplace ? (
        <div className="find-widget__row find-widget__row--replace" role="group" aria-label="Replace">
          <Icon name="replace" className="icon find-widget__glyph" />
          <div className="find-widget__field find-widget__field--quiet">
            <input
              ref={replaceRef}
              className="find-widget__input"
              type="text"
              spellCheck={false}
              autoComplete="off"
              aria-label="Replace with"
              placeholder="Replace"
              value={find.replacement}
              onChange={(event) => {
                const replacement = event.currentTarget.value;
                update((state) => setReplacement(state, replacement));
              }}
            />
          </div>
          <button className="button button--quiet" type="button" disabled={!canReplace}
            title="Replace this match (Enter)" onClick={() => onReplace("current")}>
            Replace
          </button>
          <button className="button button--quiet" type="button" disabled={!canReplace || tooMany}
            title={tooMany ? "Too many matches: narrow the search first" : "Replace all matches (Ctrl/⌘+Enter)"}
            onClick={() => onReplace("all")}>
            All
          </button>
        </div>
      ) : null}
      {find.replaceOpen && filtering ? (
        <div className="find-widget__banner">Show all to replace: the matching view is read-only.</div>
      ) : null}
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
      {filtering ? (
        <div className="find-widget__row find-widget__row--inner" role="search" aria-label="Find in results">
          <span className="find-widget__label">Find in Results</span>
          <div className="find-widget__field" data-error={innerInvalid || innerEmpty || undefined}>
            <input
              ref={innerRef}
              className="find-widget__input"
              type="text"
              spellCheck={false}
              autoComplete="off"
              aria-label="Find in results"
              aria-invalid={innerInvalid || undefined}
              placeholder="Find in results"
              value={find.inner.query}
              onChange={(event) => {
                const query = event.currentTarget.value;
                update((state) => setInnerQuery(state, query));
              }}
            />
            <button className="find-toggle" type="button" aria-pressed={find.inner.caseSensitive}
              aria-label="Match case in results" title="Match case"
              onClick={() => update((state) => toggleInnerOption(state, "caseSensitive"))}>
              <CaseIcon />
            </button>
            <button className="find-toggle" type="button" aria-pressed={find.inner.regex}
              aria-label="Use regular expression in results" title="Use regular expression"
              onClick={() => update((state) => toggleInnerOption(state, "regex"))}>
              <span className="icon icon--text" aria-hidden="true">.*</span>
            </button>
          </div>
          <span className="find-widget__count" role="status" aria-live="polite" data-empty={innerEmpty || undefined}>
            {innerCounter}
          </span>
          <button className="icon-button" type="button" aria-label="Previous result match" title="Previous (⇧Enter)"
            disabled={innerCount === 0} onClick={() => stepInner(-1)}>
            <Icon name="chevronUp" />
          </button>
          <button className="icon-button" type="button" aria-label="Next result match" title="Next (Enter)"
            disabled={innerCount === 0} onClick={() => stepInner(1)}>
            <Icon name="chevronDown" />
          </button>
        </div>
      ) : null}
      {find.onlyMatching && doc.filter.status === "invalid" ? (
        <div className="find-widget__banner">Fix the JSON to show only matching parts.</div>
      ) : null}
    </div>
  );
}
