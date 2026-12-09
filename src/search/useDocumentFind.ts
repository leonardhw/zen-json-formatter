import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { filterJson, type JsonFilterResult } from "../json/filterJson";
import { jsonPathAt, type JsonPathSegment } from "../json/jsonPath";
import type { FindHighlights } from "../editor/editorExtensions";
import { findMatches, type FindRange, type FindResult } from "./findMatches";
import { currentMatchIndex, initialFindState, openFind, type FindState } from "./findState";

export interface DocumentFind {
  find: FindState;
  setFind: (update: (state: FindState) => FindState) => void;
  /** Text the editor shows: the document, or the "only matching" result. */
  shownText: string;
  /** What Copy should copy: the "only matching" result as plain JSON, or the document. */
  copyText: string;
  /** True while "only matching" replaces the document (read-only). */
  filtering: boolean;
  filter: JsonFilterResult;
  result: FindResult;
  matchCount: number;
  current: number;
  highlights: FindHighlights;
  folds: readonly FindRange[] | undefined;
  /** The "find in results" search (only while filtering): its matches and current index. */
  innerResult: FindResult;
  innerCount: number;
  innerCurrent: number;
  /** True while "find in results" has a query: its matches are the ones highlighted. */
  innerActive: boolean;
  /** Count / index of the matches highlighted in the editor (inner when active, else the main find). */
  activeCount: number;
  activeCurrent: number;
  /** JSON path of the current highlighted match. */
  matchPath: JsonPathSegment[] | null;
  /** Opens (or re-focuses) the find widget; a single-line selection becomes the query. */
  openFindBar: (selection?: string) => void;
  /** Changes whenever the widget should grab focus. */
  focusToken: number;
}

const EMPTY: FindRange[] = [];

/**
 * Find state for one document view (popup or pane). `text` is the visible document; the
 * "only matching" filter reads `source` (the original paste, unwrapped and parsed losslessly).
 */
export function useDocumentFind(text: string, source: string): DocumentFind {
  const [find, setFindState] = useState(initialFindState);
  const [focusToken, setFocusToken] = useState(0);
  const openFindBar = useCallback((selection?: string) => {
    setFindState((state) => openFind(state, selection));
    setFocusToken((token) => token + 1);
  }, []);
  // Typing stays responsive on big documents: matching runs on the deferred query.
  const query = useDeferredValue(find.query);
  const { caseSensitive, regex, scope, onlyMatching, showContext, open } = find;

  const filter = useMemo<JsonFilterResult>(
    () => open && onlyMatching
      ? filterJson(source, query, { caseSensitive, regex, scope, context: showContext })
      : { status: "inactive" },
    [open, onlyMatching, source, query, caseSensitive, regex, scope, showContext],
  );
  const filtering = filter.status === "match";
  const shownText = filtering ? filter.text : text;

  const result = useMemo<FindResult>(
    () => open ? findMatches(shownText, query, { caseSensitive, regex, scope }) : { status: "empty" },
    [open, shownText, query, caseSensitive, regex, scope],
  );
  const matches = result.status === "ok" ? result.matches : EMPTY;
  const current = currentMatchIndex(find, matches.length);

  const innerQuery = useDeferredValue(find.inner.query);
  const innerActive = filtering && find.inner.query !== "";
  const innerResult = useMemo<FindResult>(
    () => filtering
      ? findMatches(shownText, innerQuery, { caseSensitive: find.inner.caseSensitive, regex: find.inner.regex, scope: "all" })
      : { status: "empty" },
    [filtering, shownText, innerQuery, find.inner.caseSensitive, find.inner.regex],
  );
  const innerMatches = innerResult.status === "ok" ? innerResult.matches : EMPTY;
  const innerCurrent = currentMatchIndex({ current: find.inner.current } as FindState, innerMatches.length);

  const shown = innerActive ? innerMatches : matches;
  const shownCurrent = innerActive ? innerCurrent : current;
  const highlights = useMemo(() => ({ matches: shown, current: shownCurrent }), [shown, shownCurrent]);
  const matchPath = useMemo(
    () => shownCurrent >= 0 ? jsonPathAt(shownText, shown[shownCurrent].from) : null,
    [shownCurrent, shown, shownText],
  );

  return {
    find,
    setFind: setFindState,
    shownText,
    copyText: filtering ? filter.json : text,
    filtering,
    filter,
    result,
    matchCount: matches.length,
    current,
    innerResult,
    innerCount: innerMatches.length,
    innerCurrent,
    innerActive,
    activeCount: shown.length,
    activeCurrent: shownCurrent,
    highlights,
    folds: filtering ? filter.folds : undefined,
    matchPath,
    openFindBar,
    focusToken,
  };
}
