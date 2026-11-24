import { valueRanges } from "../json/jsonPath";
import type { ComparisonSide } from "./types";

/** A line in Response A that shows the same JSON as a line in Response B (both 1-based). */
export interface LineAnchor {
  a: number;
  b: number;
}

function lineStarts(text: string): number[] {
  const starts = [0];
  for (let index = text.indexOf("\n"); index !== -1; index = text.indexOf("\n", index + 1)) starts.push(index + 1);
  return starts;
}

/** 1-based line of `offset`. */
function lineOf(starts: readonly number[], offset: number): number {
  let low = 0, high = starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (starts[middle] <= offset) low = middle;
    else high = middle - 1;
  }
  return low + 1;
}

/** Keeps the longest run of anchors that goes down on both sides (reordered keys would cross). */
function monotone(anchors: LineAnchor[]): LineAnchor[] {
  // Sorted by a ascending and, for one a, b descending: a strictly increasing run in b then
  // also has strictly increasing a. Patience sorting, O(n log n).
  const sorted = [...anchors].sort((left, right) => left.a - right.a || right.b - left.b);
  const tails: number[] = [];
  const previous: number[] = [];
  sorted.forEach((anchor, index) => {
    let low = 0, high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (sorted[tails[middle]].b < anchor.b) low = middle + 1;
      else high = middle;
    }
    previous[index] = low > 0 ? tails[low - 1] : -1;
    tails[low] = index;
  });
  const run: LineAnchor[] = [];
  for (let index = tails.at(-1) ?? -1; index !== -1; index = previous[index]) run.push(sorted[index]);
  return run.reverse();
}

/**
 * Line pairs for synchronised scrolling: wherever a JSON path exists on both sides, the line
 * where its value starts and the line where it ends are paired. Content only one side has
 * (a missing property) falls between anchors, where `mapLine` interpolates.
 */
export function lineAnchors(a: string, b: string): LineAnchor[] {
  if (a.trim() === "" || b.trim() === "") return [];
  const rangesA = valueRanges(a), rangesB = valueRanges(b);
  const startsA = lineStarts(a), startsB = lineStarts(b);
  const anchors: LineAnchor[] = [];
  for (const [path, rangeA] of rangesA) {
    const rangeB = rangesB.get(path);
    if (!rangeB) continue;
    anchors.push({ a: lineOf(startsA, rangeA.from), b: lineOf(startsB, rangeB.from) });
    anchors.push({ a: lineOf(startsA, rangeA.to - 1), b: lineOf(startsB, rangeB.to - 1) });
  }
  return monotone(anchors);
}

/**
 * The line on the other side that shows the same content as (fractional, 1-based) `line` on
 * side `from`: exact at anchors, linear in between, the same offset past the ends.
 */
export function mapLine(anchors: readonly LineAnchor[], line: number, from: ComparisonSide): number {
  if (anchors.length === 0) return line;
  const to: ComparisonSide = from === "a" ? "b" : "a";
  let low = 0, high = anchors.length - 1;
  if (line <= anchors[0][from]) return line - anchors[0][from] + anchors[0][to];
  if (line >= anchors[high][from]) return line - anchors[high][from] + anchors[high][to];
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (anchors[middle][from] <= line) low = middle;
    else high = middle;
  }
  const before = anchors[low], after = anchors[high];
  return before[to] + ((line - before[from]) * (after[to] - before[to])) / (after[from] - before[from]);
}
