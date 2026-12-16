import { describeJsonError } from "../json/describeJsonError";
import { formatJson, formatJsonLayout } from "../json/formatJson";
import type { SerializeOptions } from "../json/serializeJson";
import { valueRanges } from "../json/jsonPath";
import { parseJson } from "../json/losslessJson";
import { diffJson, type DifferenceKind, type JsonDiffResult, type JsonDifference } from "./jsonDiff";
import type { ComparisonParseError, ComparisonSide } from "./types";

/**
 * Both responses and, once both parse, their differences. `refreshComparison` recomputes the
 * result after edits (the workspace calls it debounced), so there is no separate compare step.
 */
export interface ComparisonState {
  a: string; b: string;
  errors: ComparisonParseError[];
  result?: JsonDiffResult;
  selectedDifferenceId?: string;
  hiddenKinds: DifferenceKind[];
}
export const DIFFERENCE_KINDS: readonly DifferenceKind[] = ["type", "value", "missing"];
const other = (side: ComparisonSide): ComparisonSide => side === "a" ? "b" : "a";
export const createComparisonState = (responseA = ""): ComparisonState =>
  ({ a: responseA, b: "", errors: [], hiddenKinds: [] });
export const editComparisonSide = (state: ComparisonState, side: ComparisonSide, text: string): ComparisonState =>
  ({ ...state, [side]: text, errors: state.errors.filter((error) => error.side !== side) });
export const clearComparisonSide = (state: ComparisonState, side: ComparisonSide) => editComparisonSide(state, side, "");
export const swapComparisonSides = (state: ComparisonState): ComparisonState =>
  ({ ...state, a: state.b, b: state.a, errors: state.errors.map((error) => ({ ...error, side: other(error.side) })) });

export const visibleDifferences = (state: ComparisonState): JsonDifference[] =>
  state.result?.differences.filter((item) => !state.hiddenKinds.includes(item.kind)) ?? [];
const keepSelectionVisible = (state: ComparisonState): ComparisonState => {
  const visible = visibleDifferences(state);
  return visible.some((item) => item.id === state.selectedDifferenceId) ? state
    : { ...state, selectedDifferenceId: visible[0]?.id };
};

export function prettifyComparisonSide(state: ComparisonState, side: ComparisonSide): ComparisonState {
  const parsed = formatJson(state[side]);
  if (parsed.status === "empty") return state;
  if (parsed.status === "invalid") {
    const error = { side, ...describeJsonError(parsed.error, state[side]) };
    return { ...state, errors: [...state.errors.filter((item) => item.side !== side), error] };
  }
  return editComparisonSide(state, side, parsed.formatted);
}

/** Rewrites one response in a layout (smart, minified, …), optionally with sorted keys; invalid JSON reports its error. */
export function layoutComparisonSide(state: ComparisonState, side: ComparisonSide, options: SerializeOptions): ComparisonState {
  const parsed = formatJsonLayout(state[side], options);
  if (parsed.status === "empty") return state;
  if (parsed.status === "invalid") {
    const error = { side, ...describeJsonError(parsed.error, state[side]) };
    return { ...state, errors: [...state.errors.filter((item) => item.side !== side), error] };
  }
  return editComparisonSide(state, side, parsed.formatted);
}

/** A paste is prettified (lossless numbers) like in the panes; text that does not parse is kept as pasted. */
export function pasteComparisonSide(state: ComparisonState, side: ComparisonSide, text: string): ComparisonState {
  const parsed = formatJson(text);
  return editComparisonSide(state, side, parsed.status === "valid" ? parsed.formatted : text);
}

/** Parses both sides; diffs them when both hold valid JSON, keeping the selected difference if it still exists. */
export function refreshComparison(state: ComparisonState): ComparisonState {
  const values: Partial<Record<ComparisonSide, unknown>> = {};
  const errors = (["a", "b"] as const).flatMap((side): ComparisonParseError[] => {
    if (state[side].trim() === "") return [];
    try {
      values[side] = parseJson(state[side]);
      return [];
    } catch (error) {
      return [{ side, ...describeJsonError(error instanceof Error ? error : new Error("Unable to parse JSON"), state[side]) }];
    }
  });
  if (!("a" in values) || !("b" in values)) return { ...state, errors, result: undefined, selectedDifferenceId: undefined };
  const result = inDocumentOrder(diffJson(values.a, values.b), state.a, state.b);
  const kept = result.differences.some((item) => item.id === state.selectedDifferenceId);
  return keepSelectionVisible({ ...state, errors, result, selectedDifferenceId: kept ? state.selectedDifferenceId : undefined });
}

/**
 * diffJson walks keys sorted; the list follows Response A's text instead (as the user reads it).
 * An entry only in B goes where its parent ends in A, in B's order.
 */
function inDocumentOrder(result: JsonDiffResult, a: string, b: string): JsonDiffResult {
  const rangesA = valueRanges(a), rangesB = valueRanges(b);
  const key = (item: JsonDifference): [number, number] => {
    const own = rangesA.get(item.path);
    const anchor = own ? own.from : (rangesA.get(item.parent ?? "$")?.to ?? a.length) - 1;
    return [anchor, rangesB.get(item.path)?.from ?? 0];
  };
  const keyed = result.differences.map((item) => ({ item, key: key(item) }));
  keyed.sort((left, right) => left.key[0] - right.key[0] || left.key[1] - right.key[1]);
  return { ...result, differences: keyed.map(({ item }) => item) };
}

/** The filter chips: all kinds, or just one. */
export const showDifferenceKind = (state: ComparisonState, kind: DifferenceKind | "all"): ComparisonState =>
  keepSelectionVisible({ ...state, hiddenKinds: kind === "all" ? [] : DIFFERENCE_KINDS.filter((item) => item !== kind) });
export const selectDifference = (state: ComparisonState, id: string): ComparisonState =>
  ({ ...state, selectedDifferenceId: id });
export function selectAdjacentDifference(state: ComparisonState, direction: -1 | 1): ComparisonState {
  const items = visibleDifferences(state);
  if (!items.length) return { ...state, selectedDifferenceId: undefined };
  const current = items.findIndex((item) => item.id === state.selectedDifferenceId);
  return { ...state, selectedDifferenceId: items[(current + direction + items.length) % items.length].id };
}
