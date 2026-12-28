import type { FindOptions, FindScope } from "./findMatches";

/** The second "Find in results" search, run inside the \"only matching\" view. */
export interface InnerFindState {
  query: string;
  caseSensitive: boolean;
  regex: boolean;
  current: number;
}

export interface FindState extends FindOptions {
  open: boolean;
  query: string;
  /** Show only the matching parts of the document (read-only). */
  onlyMatching: boolean;
  /** In "only matching": also show the matching record's other fields (variant B). */
  showContext: boolean;
  /** Index of the current match. */
  current: number;
  inner: InnerFindState;
  /** The replace row is open under the find row. */
  replaceOpen: boolean;
  replacement: string;
}

export type FindToggle = "caseSensitive" | "regex" | "onlyMatching" | "showContext";

export const initialFindState: FindState = {
  open: false,
  query: "",
  caseSensitive: false,
  regex: false,
  scope: "all",
  onlyMatching: false,
  showContext: true,
  current: 0,
  inner: { query: "", caseSensitive: false, regex: false, current: 0 },
  replaceOpen: false,
  replacement: "",
};

const SCOPES: FindScope[] = ["all", "keys", "values"];

/** Opens the bar; a single-line editor selection becomes the query. */
export function openFind(state: FindState, selection = ""): FindState {
  const prefill = selection !== "" && !selection.includes("\n") ? selection : undefined;
  return { ...state, open: true, ...(prefill !== undefined ? { query: prefill, current: 0 } : {}) };
}

/** Closing clears highlights and leaves "only matching", so the full document is back. */
export const closeFind = (state: FindState): FindState =>
  ({ ...state, open: false, query: "", onlyMatching: false, current: 0, inner: initialFindState.inner });

export const toggleReplace = (state: FindState): FindState => ({ ...state, replaceOpen: !state.replaceOpen });

export const setReplacement = (state: FindState, replacement: string): FindState => ({ ...state, replacement });

export const setFindQuery = (state: FindState, query: string): FindState => ({ ...state, query, current: 0 });

export const toggleFindOption = (state: FindState, option: FindToggle): FindState =>
  ({ ...state, [option]: !state[option], current: 0 });

export const setFindScope = (state: FindState, scope: FindScope): FindState => ({ ...state, scope, current: 0 });

export const cycleFindScope = (state: FindState): FindState =>
  setFindScope(state, SCOPES[(SCOPES.indexOf(state.scope) + 1) % SCOPES.length]);

/** Moves to the next/previous match, wrapping around. */
export function stepFindMatch(state: FindState, direction: 1 | -1, total: number): FindState {
  if (total === 0) return { ...state, current: 0 };
  return { ...state, current: (Math.min(state.current, total - 1) + direction + total) % total };
}

/** The current match index clamped to the match count (the document may have changed). */
export const currentMatchIndex = (state: FindState, total: number) =>
  total === 0 ? -1 : Math.min(state.current, total - 1);

export const setInnerQuery = (state: FindState, query: string): FindState =>
  ({ ...state, inner: { ...state.inner, query, current: 0 } });

export const toggleInnerOption = (state: FindState, option: "caseSensitive" | "regex"): FindState =>
  ({ ...state, inner: { ...state.inner, [option]: !state.inner[option], current: 0 } });

/** Moves to the next/previous "find in results" match, wrapping around. */
export function stepInnerMatch(state: FindState, direction: 1 | -1, total: number): FindState {
  const current = total === 0 ? 0 : (Math.min(state.inner.current, total - 1) + direction + total) % total;
  return { ...state, inner: { ...state.inner, current } };
}
