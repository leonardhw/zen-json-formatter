import { describe, expect, it } from "vitest";
import {
  EMPTY_LAYOUT_MEMORY,
  LAYOUT_STORAGE_KEY,
  MIN_PANE_FRACTION,
  arrangePanes,
  defaultArrangement,
  moveDivider,
  paneDividers,
  paneRects,
  presetsFor,
  readLayoutMemory,
  resetDivider,
  recallArrangement,
  recallPreset,
  rememberArrangement,
  writeLayoutMemory,
} from "./paneLayout";

describe("pane layout", () => {
  it("offers presets that fill every slot for each pane count", () => {
    expect(presetsFor(1).map((preset) => preset.preset)).toEqual(["single"]);
    expect(presetsFor(2).map((preset) => preset.preset)).toEqual(["columns-2", "main-side"]);
    expect(presetsFor(3).map((preset) => preset.preset)).toEqual(["main-stack", "columns-3", "focus-center"]);
    expect(presetsFor(4).map((preset) => preset.preset)).toEqual(["grid", "columns-4"]);
  });

  it("defaults three panes to a main pane beside a stack, leaving no empty slot", () => {
    expect(defaultArrangement(3).preset).toBe("main-stack");
    expect(paneRects(defaultArrangement(3))).toEqual([
      { x: 0, y: 0, width: 0.5, height: 1 },
      { x: 0.5, y: 0, width: 0.5, height: 0.5 },
      { x: 0.5, y: 0.5, width: 0.5, height: 0.5 },
    ]);
  });

  it("copies preset sizes so resizing never mutates the preset", () => {
    const first = arrangePanes("grid");
    moveDivider(first, { kind: "row", column: 0, index: 0 }, 0.8);
    expect(arrangePanes("grid").rows[0]).toEqual([0.5, 0.5]);
  });

  it("places column dividers across the grid and row dividers within their column", () => {
    expect(paneDividers(arrangePanes("main-stack"))).toEqual([
      { divider: { kind: "column", index: 0 }, position: 0.5, x: 0, width: 1 },
      { divider: { kind: "row", column: 1, index: 0 }, position: 0.5, x: 0.5, width: 0.5 },
    ]);
  });

  it("moves a column divider between its two neighbours only", () => {
    const moved = moveDivider(arrangePanes("columns-3"), { kind: "column", index: 1 }, 0.5);
    expect(moved.columns[0]).toBeCloseTo(1 / 3);
    expect(moved.columns[1]).toBeCloseTo(1 / 6);
    expect(moved.columns[2]).toBeCloseTo(1 / 2);
    expect(moved.preset).toBe("columns-3");
  });

  it("moves one column's row divider without touching the other column", () => {
    const moved = moveDivider(arrangePanes("grid"), { kind: "row", column: 1, index: 0 }, 0.3);
    expect(moved.rows[0]).toEqual([0.5, 0.5]);
    expect(moved.rows[1][0]).toBeCloseTo(0.3);
    expect(moved.rows[1][1]).toBeCloseTo(0.7);
  });

  it("puts a divider back where its layout has it (double-click), leaving the others", () => {
    const grid = moveDivider(moveDivider(arrangePanes("grid"), { kind: "column", index: 0 }, 0.7),
      { kind: "row", column: 1, index: 0 }, 0.2);
    const reset = resetDivider(grid, { kind: "column", index: 0 });
    expect(reset.columns).toEqual([0.5, 0.5]);
    expect(reset.rows[1][0]).toBeCloseTo(0.2);
    expect(resetDivider(reset, { kind: "row", column: 1, index: 0 }).rows[1]).toEqual([0.5, 0.5]);
  });

  it("keeps both neighbours at the minimum size and ignores non-finite positions", () => {
    const layout = arrangePanes("columns-2");
    expect(moveDivider(layout, { kind: "column", index: 0 }, -1).columns[0]).toBe(MIN_PANE_FRACTION);
    expect(moveDivider(layout, { kind: "column", index: 0 }, 2).columns[1]).toBeCloseTo(MIN_PANE_FRACTION);
    expect(moveDivider(layout, { kind: "column", index: 0 }, NaN)).toBe(layout);
  });

  it("remembers sizes per layout and the last layout per pane count", () => {
    const wide = moveDivider(arrangePanes("columns-4"), { kind: "column", index: 0 }, 0.4);
    const memory = rememberArrangement(EMPTY_LAYOUT_MEMORY, wide);

    expect(recallArrangement(memory, 4)).toEqual(wide);
    expect(recallArrangement(memory, 2)).toEqual(arrangePanes("columns-2"));
    expect(recallPreset(memory, "grid")).toEqual(arrangePanes("grid"));
  });

  it("round-trips memory through storage and drops entries that no longer fit", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
    const memory = rememberArrangement(EMPTY_LAYOUT_MEMORY,
      moveDivider(arrangePanes("columns-2"), { kind: "column", index: 0 }, 0.7));
    writeLayoutMemory(memory, storage);
    expect(readLayoutMemory(storage)).toEqual(memory);

    store.set(LAYOUT_STORAGE_KEY, JSON.stringify({
      sizes: { "columns-2": { columns: [0.05, 0.95], rows: [[1], [1]] }, grid: { columns: [1], rows: [[1]] } },
      chosen: { 2: "grid", 3: "columns-3" },
    }));
    expect(readLayoutMemory(storage)).toEqual({ sizes: {}, chosen: { 3: "columns-3" } });

    store.set(LAYOUT_STORAGE_KEY, "{not json");
    expect(readLayoutMemory(storage)).toEqual(EMPTY_LAYOUT_MEMORY);
    expect(readLayoutMemory({ getItem: () => { throw new Error("blocked"); }, setItem: () => {} }))
      .toEqual(EMPTY_LAYOUT_MEMORY);
  });
});
