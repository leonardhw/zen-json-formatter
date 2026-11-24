import { describe, expect, it } from "vitest";
import { MIN_PANE_FRACTION } from "../workspace/paneLayout";
import {
  COMPARE_SPLIT_STORAGE_KEY, DEFAULT_COMPARE_SPLIT, DEFAULT_EDITORS_SHARE, MIN_EDITORS_PX, MIN_EDITORS_PX_STACKED,
  MIN_RESULTS_PX, compareTracks,
  editorsTracks, readCompareSplit, resetCompareSplit, resetEditorsShare, resizeCompareSplit, resizeEditorsShare,
  writeCompareSplit,
} from "./compareSplit";

const column = { kind: "column", index: 0 } as const;
const row = { kind: "row", column: 0, index: 0 } as const;

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value), values };
}

describe("compare split", () => {
  it("lays Response A and B out side by side, or stacked on narrow screens", () => {
    expect(compareTracks(DEFAULT_COMPARE_SPLIT, false)).toEqual({ columns: [0.5, 0.5], rows: [[1], [1]] });
    expect(compareTracks({ ...DEFAULT_COMPARE_SPLIT, sideBySide: 0.6, stacked: 0.3 }, true)).toEqual({ columns: [1], rows: [[0.3, 0.7]] });
  });

  it("resizes the split for the current orientation only, within the minimum size", () => {
    const wide = resizeCompareSplit(DEFAULT_COMPARE_SPLIT, false, column, 0.7);
    expect(wide.sideBySide).toBeCloseTo(0.7);
    expect(wide.stacked).toBe(0.5);
    const narrow = resizeCompareSplit(wide, true, row, 0.95);
    expect(narrow.stacked).toBeCloseTo(1 - MIN_PANE_FRACTION);
    expect(narrow.sideBySide).toBeCloseTo(0.7);
    expect(resizeCompareSplit(wide, false, column, NaN)).toEqual(wide);
  });

  it("resets the current orientation to 50/50 (double-click)", () => {
    const split = { sideBySide: 0.7, stacked: 0.3, editors: 0.8 };
    expect(resetCompareSplit(split, false)).toEqual({ sideBySide: 0.5, stacked: 0.3, editors: 0.8 });
    expect(resetCompareSplit(split, true)).toEqual({ sideBySide: 0.7, stacked: 0.5, editors: 0.8 });
  });

  it("remembers only the two sizes, and ignores stale or edited storage", () => {
    const storage = memoryStorage();
    writeCompareSplit({ sideBySide: 0.62, stacked: 0.4, editors: 0.7 }, storage);
    expect(JSON.parse(storage.values.get(COMPARE_SPLIT_STORAGE_KEY)!)).toEqual({ sideBySide: 0.62, stacked: 0.4, editors: 0.7 });
    expect(readCompareSplit(storage)).toEqual({ sideBySide: 0.62, stacked: 0.4, editors: 0.7 });
    // Stored before the list became resizable: keep the A/B split, default the height share.
    expect(readCompareSplit(memoryStorage({ [COMPARE_SPLIT_STORAGE_KEY]: '{"sideBySide":0.6,"stacked":0.4}' })))
      .toEqual({ sideBySide: 0.6, stacked: 0.4, editors: DEFAULT_EDITORS_SHARE });

    expect(readCompareSplit(memoryStorage({ [COMPARE_SPLIT_STORAGE_KEY]: '{"sideBySide":0.99,"stacked":"x","a":"{}"}' })))
      .toEqual(DEFAULT_COMPARE_SPLIT);
    expect(readCompareSplit(memoryStorage({ [COMPARE_SPLIT_STORAGE_KEY]: "not json" }))).toEqual(DEFAULT_COMPARE_SPLIT);
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(readCompareSplit(broken)).toEqual(DEFAULT_COMPARE_SPLIT);
    expect(() => writeCompareSplit(DEFAULT_COMPARE_SPLIT, broken)).not.toThrow();
  });
});

describe("editors / differences split", () => {
  const row = { kind: "row", column: 0, index: 0 } as const;

  it("puts the editors above the differences list, about 4 : 3 by default", () => {
    expect(DEFAULT_COMPARE_SPLIT.editors).toBeCloseTo(4 / 7);
    const tracks = editorsTracks(DEFAULT_COMPARE_SPLIT, 0);
    expect(tracks.columns).toEqual([1]);
    expect(tracks.rows[0][0]).toBeCloseTo(4 / 7);
    expect(tracks.rows[0][1]).toBeCloseTo(3 / 7);
  });

  it("never lets the editors or the list (header + 2 rows) collapse", () => {
    const height = 800;
    const down = resizeEditorsShare(DEFAULT_COMPARE_SPLIT, row, 0.99, height);
    expect(down.editors).toBeCloseTo(1 - MIN_RESULTS_PX / height);
    const up = resizeEditorsShare(DEFAULT_COMPARE_SPLIT, row, 0.01, height);
    expect(up.editors).toBeCloseTo(MIN_EDITORS_PX / height);
    expect(resizeEditorsShare(DEFAULT_COMPARE_SPLIT, row, 0.4, height).editors).toBeCloseTo(0.4);
    expect(resizeEditorsShare(DEFAULT_COMPARE_SPLIT, row, NaN, height)).toEqual(DEFAULT_COMPARE_SPLIT);
  });

  it("applies the minimums to a remembered share when the window is now smaller", () => {
    const tall = { ...DEFAULT_COMPARE_SPLIT, editors: 0.9 };
    expect(editorsTracks(tall, 400).rows[0][1]).toBeCloseTo(MIN_RESULTS_PX / 400);
    expect(editorsTracks(tall, 0).rows[0][0]).toBeCloseTo(0.85); // height unknown: only the fraction minimum
  });

  it("keeps more room for the editors when Response A and B are stacked", () => {
    const height = 800;
    expect(resizeEditorsShare(DEFAULT_COMPARE_SPLIT, row, 0.01, height, true).editors).toBeCloseTo(MIN_EDITORS_PX_STACKED / height);
    expect(editorsTracks({ ...DEFAULT_COMPARE_SPLIT, editors: 0.2 }, height, true).rows[0][0]).toBeCloseTo(MIN_EDITORS_PX_STACKED / height);
    expect(MIN_EDITORS_PX_STACKED).toBeGreaterThan(MIN_EDITORS_PX);
  });

  it("resets to the default on double-click, leaving the A/B split alone", () => {
    expect(resetEditorsShare({ sideBySide: 0.7, stacked: 0.3, editors: 0.8 }))
      .toEqual({ sideBySide: 0.7, stacked: 0.3, editors: DEFAULT_EDITORS_SHARE });
  });
});
