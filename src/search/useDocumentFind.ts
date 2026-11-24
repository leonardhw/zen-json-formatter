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
  /** JSON path of the current match. */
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
  const highlights = useMemo(() => ({ matches, current }), [matches, current]);
  const matchPath = useMemo(
    () => current >= 0 ? jsonPathAt(shownText, matches[current].from) : null,
    [current, matches, shownText],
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
    highlights,
    folds: filtering ? filter.folds : undefined,
    matchPath,
    openFindBar,
    focusToken,
  };
}
