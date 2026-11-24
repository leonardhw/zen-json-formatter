import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_EDITOR_ZOOM, EDITOR_ZOOM_STORAGE_KEY, normalizeEditorZoom,
  readEditorZoom, stepEditorZoom, writeEditorZoom,
} from "./editorZoom";

describe("editor zoom", () => {
  it.each([[undefined, 100], [null, 100], ["", 100], [NaN, 100], [74, 75], [81, 80], [149, 150], [160, 150], [190, 200], [260, 250], [999, 300]])(
    "normalizes %s to %s", (value, expected) => expect(normalizeEditorZoom(value)).toBe(expected),
  );
  it("reads missing storage as the default zoom", () => {
    expect(readEditorZoom({ getItem: () => null, setItem: vi.fn() })).toBe(DEFAULT_EDITOR_ZOOM);
  });
  it("steps and clamps", () => {
    expect(stepEditorZoom(100, 1)).toBe(110);
    expect(stepEditorZoom(75, -1)).toBe(75);
    expect(stepEditorZoom(75, 1)).toBe(80);
    expect(stepEditorZoom(150, 1)).toBe(175);
    expect(stepEditorZoom(250, 1)).toBe(300);
    expect(stepEditorZoom(300, 1)).toBe(300);
    expect(stepEditorZoom(300, -1)).toBe(250);
  });
  it("reads malformed values as default and swallows storage failures", () => {
    expect(readEditorZoom({ getItem: () => "not-a-number", setItem: vi.fn() })).toBe(DEFAULT_EDITOR_ZOOM);
    expect(readEditorZoom({ getItem: () => { throw new Error("blocked"); }, setItem: vi.fn() })).toBe(100);
    expect(() => writeEditorZoom(120, { getItem: vi.fn(), setItem: () => { throw new Error("full"); } })).not.toThrow();
  });
  it("stores only the normalized numeric preference", () => {
    const setItem = vi.fn();
    writeEditorZoom(113, { getItem: vi.fn(), setItem });
    expect(setItem).toHaveBeenCalledWith(EDITOR_ZOOM_STORAGE_KEY, "110");
  });
});
