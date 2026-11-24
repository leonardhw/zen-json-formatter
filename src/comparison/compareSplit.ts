import { MIN_PANE_FRACTION, moveDivider, type PaneDivider, type PaneSizes } from "../workspace/paneLayout";

/**
 * Compare's sizes, never content: Response A's share of the editors side by side and stacked
 * (narrow windows), and the editors' share of the height above the differences list.
 */
export interface CompareSplit {
  sideBySide: number;
  stacked: number;
  editors: number;
}

/** Figma "Compare": editors 470 px over a 350 px list, about 4 : 3. */
export const DEFAULT_EDITORS_SHARE = 4 / 7;
/** Editors side by side: a side's header (36) + status bar (24) + borders + ~4 lines of code. */
export const MIN_EDITORS_PX = 160;
/** Editors stacked (narrow windows): two sides of header + status bar + ~3 lines each. */
export const MIN_EDITORS_PX_STACKED = 256;
/** The list: its header (up to two rows when it wraps, 75) + 2 rows of 44 + borders + the grid's half gap. */
export const MIN_RESULTS_PX = 170;

export const DEFAULT_COMPARE_SPLIT: CompareSplit = { sideBySide: 0.5, stacked: 0.5, editors: DEFAULT_EDITORS_SHARE };
export const COMPARE_SPLIT_STORAGE_KEY = "zen-json-formatter.compareSplit";

/** The tracks PaneGrid draws: two columns, or one column of two rows. */
export function compareTracks(split: CompareSplit, stacked: boolean): PaneSizes {
  return stacked
    ? { columns: [1], rows: [[split.stacked, 1 - split.stacked]] }
    : { columns: [split.sideBySide, 1 - split.sideBySide], rows: [[1], [1]] };
}

/** Moves the divider with the workspace's rules (moveDivider: minimum size, finite positions). */
export function resizeCompareSplit(split: CompareSplit, stacked: boolean, divider: PaneDivider, position: number): CompareSplit {
  const tracks = moveDivider(compareTracks(split, stacked), divider, position);
  return stacked ? { ...split, stacked: tracks.rows[0][0] } : { ...split, sideBySide: tracks.columns[0] };
}

export const resetCompareSplit = (split: CompareSplit, stacked: boolean): CompareSplit =>
  stacked ? { ...split, stacked: 0.5 } : { ...split, sideBySide: 0.5 };

/** The editors' share within the pixel minimums (when the height is known, i.e. > 0). */
function clampEditorsShare(share: number, height: number, stacked: boolean): number {
  const minEditors = stacked ? MIN_EDITORS_PX_STACKED : MIN_EDITORS_PX;
  const low = Math.max(MIN_PANE_FRACTION, height > 0 ? minEditors / height : 0);
  const high = Math.min(1 - MIN_PANE_FRACTION, height > 0 ? 1 - MIN_RESULTS_PX / height : 1);
  return low > high ? low : Math.min(high, Math.max(low, share));
}

/** The outer tracks: the editors row above the differences list. */
export function editorsTracks(split: CompareSplit, height: number, stacked = false): PaneSizes {
  const editors = clampEditorsShare(split.editors, height, stacked);
  return { columns: [1], rows: [[editors, 1 - editors]] };
}

/** Moves the editors / list divider (moveDivider), then keeps both regions usable. */
export function resizeEditorsShare(
  split: CompareSplit, divider: PaneDivider, position: number, height: number, stacked = false,
): CompareSplit {
  if (!Number.isFinite(position)) return split;
  const tracks = moveDivider(editorsTracks(split, height, stacked), divider, position);
  return { ...split, editors: clampEditorsShare(tracks.rows[0][0], height, stacked) };
}

export const resetEditorsShare = (split: CompareSplit): CompareSplit => ({ ...split, editors: DEFAULT_EDITORS_SHARE });

const isShare = (value: unknown): value is number =>
  typeof value === "number" && value >= MIN_PANE_FRACTION - 1e-6 && value <= 1 - MIN_PANE_FRACTION + 1e-6;

interface SplitStorage { getItem(key: string): string | null; setItem(key: string, value: string): void; }

export function readCompareSplit(storage: SplitStorage = localStorage): CompareSplit {
  try {
    const stored = (JSON.parse(storage.getItem(COMPARE_SPLIT_STORAGE_KEY) ?? "null") ?? {}) as Partial<CompareSplit>;
    // Each share on its own: a split stored before the list became resizable has no `editors`.
    const pick = (key: keyof CompareSplit) => isShare(stored[key]) ? stored[key] : DEFAULT_COMPARE_SPLIT[key];
    return { sideBySide: pick("sideBySide"), stacked: pick("stacked"), editors: pick("editors") };
  } catch {
    return DEFAULT_COMPARE_SPLIT;
  }
}

export function writeCompareSplit({ sideBySide, stacked, editors }: CompareSplit, storage: SplitStorage = localStorage): void {
  try { storage.setItem(COMPARE_SPLIT_STORAGE_KEY, JSON.stringify({ sideBySide, stacked, editors })); }
  catch { /* in-memory state remains authoritative */ }
}
