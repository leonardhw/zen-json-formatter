import { valueRanges } from "../json/jsonPath";
import type { JsonDifference } from "./jsonDiff";
import type { ComparisonSide } from "./types";

/** `removed`: only on the left (missing on the right); `added`: only on the right. */
export type DiffMarkKind = "type" | "value" | "added" | "removed";

export interface DiffMark {
  from: number;
  to: number;
  kind: DiffMarkKind;
  selected: boolean;
}

export interface SideMarks {
  marks: DiffMark[];
  /** Where to scroll for the selected difference: its own text, or its parent where it is missing. */
  focus?: number;
}

/** Locates the differences in one side's own text (keys in the user's order, not the diff's sorted order). */
export function sideMarks(
  text: string,
  differences: readonly JsonDifference[],
  selectedId: string | undefined,
  side: ComparisonSide,
): SideMarks {
  const ranges = valueRanges(text);
  const marks: DiffMark[] = [];
  let focus: number | undefined;
  for (const difference of differences) {
    const selected = difference.id === selectedId;
    if (difference.kind === "missing" && difference.missingFrom === side) {
      if (selected) focus = ranges.get(difference.parent ?? "$")?.from;
      continue;
    }
    const range = ranges.get(difference.path);
    if (!range) continue;
    const kind = difference.kind !== "missing" ? difference.kind : difference.missingFrom === "b" ? "removed" : "added";
    marks.push({ ...range, kind, selected });
    if (selected) focus = range.from;
  }
  return { marks: marks.sort((left, right) => left.from - right.from), focus };
}
