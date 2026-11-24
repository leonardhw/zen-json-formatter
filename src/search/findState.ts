import type { FindOptions, FindScope } from "./findMatches";

export interface FindState extends FindOptions {
  open: boolean;
  query: string;
  /** Show only the matching parts of the document (read-only). */
  onlyMatching: boolean;
  /** In "only matching": also show the matching record's other fields (variant B). */
  showContext: boolean;
  /** Index of the current match. */
  current: number;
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
};

const SCOPES: FindScope[] = ["all", "keys", "values"];

/** Opens the bar; a single-line editor selection becomes the query. */
export function openFind(state: FindState, selection = ""): FindState {
  const prefill = selection !== "" && !selection.includes("\n") ? selection : undefined;
  return { ...state, open: true, ...(prefill !== undefined ? { query: prefill, current: 0 } : {}) };
}

/** Closing clears highlights and leaves "only matching", so the full document is back. */
export const closeFind = (state: FindState): FindState =>
  ({ ...state, open: false, query: "", onlyMatching: false, current: 0 });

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
