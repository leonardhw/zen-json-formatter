import { describe, expect, it } from "vitest";
import { COMPACT_VIEW_STORAGE_KEY, isCompactViewShortcut, readCompactView, writeCompactView } from "./compactView";

const memory = (initial: Record<string, string> = {}) => {
  const data = { ...initial };
  return { data, getItem: (key: string) => data[key] ?? null, setItem: (key: string, value: string) => { data[key] = value; } };
};

describe("compact view", () => {
  it("is off by default and remembers the choice", () => {
    const storage = memory();
    expect(readCompactView(storage)).toBe(false);
    writeCompactView(true, storage);
    expect(storage.data[COMPACT_VIEW_STORAGE_KEY]).toBe("1");
    expect(readCompactView(storage)).toBe(true);
    writeCompactView(false, storage);
    expect(readCompactView(storage)).toBe(false);
  });

  it("survives unavailable storage", () => {
    const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } };
    expect(readCompactView(broken)).toBe(false);
    expect(() => writeCompactView(true, broken)).not.toThrow();
  });

  it("matches only Alt+Shift+Z", () => {
    const base = { code: "KeyZ", altKey: true, shiftKey: true, ctrlKey: false, metaKey: false };
    expect(isCompactViewShortcut(base)).toBe(true);
    expect(isCompactViewShortcut({ ...base, shiftKey: false })).toBe(false);
    expect(isCompactViewShortcut({ ...base, metaKey: true })).toBe(false);
    expect(isCompactViewShortcut({ ...base, code: "KeyY" })).toBe(false);
  });
});
