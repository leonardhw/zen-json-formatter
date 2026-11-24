// Pane arrangements are columns of rows. Sizes are fractions of the grid that
// sum to 1 (per column for rows); panes fill the slots column by column.

export type LayoutPresetId =
  | "single"
  | "columns-2"
  | "main-side"
  | "columns-3"
  | "main-stack"
  | "focus-center"
  | "grid"
  | "columns-4";

export interface PaneArrangement {
  preset: LayoutPresetId;
  columns: number[];
  rows: number[][];
}

/** Just the track sizes: what the grid, its dividers and resizing need. */
export type PaneSizes = Pick<PaneArrangement, "columns" | "rows">;

export interface LayoutPreset extends PaneArrangement {
  label: string;
}

export const LAYOUT_PRESETS: readonly LayoutPreset[] = [
  { preset: "single", label: "Single pane", columns: [1], rows: [[1]] },
  { preset: "columns-2", label: "Two columns", columns: [1 / 2, 1 / 2], rows: [[1], [1]] },
  { preset: "main-side", label: "Wide and narrow", columns: [2 / 3, 1 / 3], rows: [[1], [1]] },
  { preset: "main-stack", label: "Main and stacked", columns: [1 / 2, 1 / 2], rows: [[1], [1 / 2, 1 / 2]] },
  { preset: "columns-3", label: "Three columns", columns: [1 / 3, 1 / 3, 1 / 3], rows: [[1], [1], [1]] },
  { preset: "focus-center", label: "Wide center", columns: [1 / 4, 1 / 2, 1 / 4], rows: [[1], [1], [1]] },
  { preset: "grid", label: "Grid", columns: [1 / 2, 1 / 2], rows: [[1 / 2, 1 / 2], [1 / 2, 1 / 2]] },
  { preset: "columns-4", label: "Four columns", columns: [1 / 4, 1 / 4, 1 / 4, 1 / 4], rows: [[1], [1], [1], [1]] },
];

/** Smallest share of the grid a column, or a row within its column, may shrink to. */
export const MIN_PANE_FRACTION = 0.15;

export function slotCount(arrangement: PaneArrangement): number {
  return arrangement.rows.reduce((total, column) => total + column.length, 0);
}

export function presetsFor(paneCount: number): LayoutPreset[] {
  return LAYOUT_PRESETS.filter((preset) => slotCount(preset) === paneCount);
}

function findPreset(preset: LayoutPresetId): LayoutPreset {
  return LAYOUT_PRESETS.find((candidate) => candidate.preset === preset)!;
}

export function arrangePanes(preset: LayoutPresetId): PaneArrangement {
  const found = findPreset(preset);
  return { preset, columns: [...found.columns], rows: found.rows.map((column) => [...column]) };
}

/** The first preset listed for a pane count is its default. */
export function defaultArrangement(paneCount: number): PaneArrangement {
  return arrangePanes(presetsFor(paneCount)[0].preset);
}

export interface PaneRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function starts(sizes: number[]): number[] {
  let offset = 0;
  return sizes.map((size) => {
    const start = offset;
    offset += size;
    return start;
  });
}

export function paneRects(arrangement: PaneSizes): PaneRect[] {
  const columnStarts = starts(arrangement.columns);
  return arrangement.rows.flatMap((rows, column) => {
    const rowStarts = starts(rows);
    return rows.map((height, row) => ({
      x: columnStarts[column],
      y: rowStarts[row],
      width: arrangement.columns[column],
      height,
    }));
  });
}

/** A boundary between columns `index` and `index + 1`, or between rows of one column. */
export type PaneDivider =
  | { kind: "column"; index: number }
  | { kind: "row"; column: number; index: number };

export interface PlacedDivider {
  divider: PaneDivider;
  /** Where the boundary sits, as a fraction of the grid's width (column) or height (row). */
  position: number;
  /** Row dividers span only their column. */
  x: number;
  width: number;
}

export function paneDividers(arrangement: PaneSizes): PlacedDivider[] {
  const columnStarts = starts(arrangement.columns);
  const columns = arrangement.columns.slice(1).map((_, index): PlacedDivider => ({
    divider: { kind: "column", index },
    position: columnStarts[index + 1],
    x: 0,
    width: 1,
  }));
  const rows = arrangement.rows.flatMap((sizes, column) =>
    starts(sizes).slice(1).map((position, index): PlacedDivider => ({
      divider: { kind: "row", column, index },
      position,
      x: columnStarts[column],
      width: arrangement.columns[column],
    })),
  );
  return [...columns, ...rows];
}

function moveBoundary(sizes: number[], index: number, position: number): number[] {
  const start = starts(sizes)[index];
  const pair = sizes[index] + sizes[index + 1];
  const first = Math.min(pair - MIN_PANE_FRACTION, Math.max(MIN_PANE_FRACTION, position - start));
  const next = [...sizes];
  next[index] = first;
  next[index + 1] = pair - first;
  return next;
}

/** Moves a divider to `position`, keeping both neighbours at least MIN_PANE_FRACTION. */
export function moveDivider<T extends PaneSizes>(
  arrangement: T,
  divider: PaneDivider,
  position: number,
): T {
  if (!Number.isFinite(position)) return arrangement;
  if (divider.kind === "column") {
    return { ...arrangement, columns: moveBoundary(arrangement.columns, divider.index, position) };
  }
  return {
    ...arrangement,
    rows: arrangement.rows.map((sizes, column) =>
      column === divider.column ? moveBoundary(sizes, divider.index, position) : sizes),
  };
}

const sameDivider = (left: PaneDivider, right: PaneDivider) =>
  left.kind === right.kind && left.index === right.index
  && (left.kind === "column" || left.column === (right as typeof left).column);

/** Puts one divider back where its layout's preset has it (double-click on the divider). */
export function resetDivider(arrangement: PaneArrangement, divider: PaneDivider): PaneArrangement {
  const home = paneDividers(findPreset(arrangement.preset)).find((placed) => sameDivider(placed.divider, divider));
  return home ? moveDivider(arrangement, divider, home.position) : arrangement;
}

export const LAYOUT_STORAGE_KEY = "zen-json-formatter.paneLayout";

/** Sizes per layout and the last layout picked per pane count. Never holds JSON content. */
export interface LayoutMemory {
  sizes: Partial<Record<LayoutPresetId, PaneSizes>>;
  chosen: Partial<Record<string, LayoutPresetId>>;
}

export const EMPTY_LAYOUT_MEMORY: LayoutMemory = { sizes: {}, chosen: {} };

function isTrack(sizes: unknown, length: number): sizes is number[] {
  return Array.isArray(sizes) && sizes.length === length
    && sizes.every((size) => typeof size === "number" && size >= MIN_PANE_FRACTION - 1e-6)
    && Math.abs(sizes.reduce((total: number, size: number) => total + size, 0) - 1) < 1e-6;
}

function fitsPreset(preset: LayoutPreset, sizes: unknown): sizes is PaneSizes {
  const { columns, rows } = (sizes ?? {}) as Partial<PaneSizes>;
  return isTrack(columns, preset.columns.length)
    && Array.isArray(rows) && rows.length === preset.rows.length
    && preset.rows.every((column, index) => isTrack(rows[index], column.length));
}

/** A layout with its remembered sizes, or its default sizes. */
export function recallPreset(memory: LayoutMemory, preset: LayoutPresetId): PaneArrangement {
  const sizes = memory.sizes[preset];
  return sizes ? { preset, columns: [...sizes.columns], rows: sizes.rows.map((column) => [...column]) }
    : arrangePanes(preset);
}

/** The last layout picked for this pane count, or the count's default. */
export function recallArrangement(memory: LayoutMemory, paneCount: number): PaneArrangement {
  const chosen = memory.chosen[paneCount];
  const fits = presetsFor(paneCount).some((preset) => preset.preset === chosen);
  return fits ? recallPreset(memory, chosen!) : recallPreset(memory, defaultArrangement(paneCount).preset);
}

export function rememberArrangement(memory: LayoutMemory, arrangement: PaneArrangement): LayoutMemory {
  const { preset, columns, rows } = arrangement;
  return {
    sizes: { ...memory.sizes, [preset]: { columns, rows } },
    chosen: { ...memory.chosen, [slotCount(arrangement)]: preset },
  };
}

/** Keeps only entries that still fit a known layout, so stale or edited storage can't break the grid. */
export function parseLayoutMemory(value: unknown): LayoutMemory {
  const { sizes, chosen } = (value ?? {}) as Partial<Record<keyof LayoutMemory, Record<string, unknown>>>;
  const memory: LayoutMemory = { sizes: {}, chosen: {} };
  for (const preset of LAYOUT_PRESETS) {
    const remembered = sizes?.[preset.preset];
    if (fitsPreset(preset, remembered)) memory.sizes[preset.preset] = remembered;
  }
  for (const [count, preset] of Object.entries(chosen ?? {})) {
    if (presetsFor(Number(count)).some((candidate) => candidate.preset === preset)) {
      memory.chosen[count] = preset as LayoutPresetId;
    }
  }
  return memory;
}

interface LayoutStorage { getItem(key: string): string | null; setItem(key: string, value: string): void; }

export function readLayoutMemory(storage: LayoutStorage = localStorage): LayoutMemory {
  try { return parseLayoutMemory(JSON.parse(storage.getItem(LAYOUT_STORAGE_KEY) ?? "null")); }
  catch { return EMPTY_LAYOUT_MEMORY; }
}

export function writeLayoutMemory(memory: LayoutMemory, storage: LayoutStorage = localStorage): void {
  try { storage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(memory)); }
  catch { /* in-memory state remains authoritative */ }
}
