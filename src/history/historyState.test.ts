import { describe, expect, it } from "vitest";
import {
  addPaste,
  MAX_HISTORY_ENTRIES,
  mergeHistory,
  removeEntry,
  updateEntry,
  type HistoryEntry,
} from "./historyState";

function entry(id: string, text = `{"${id}":1}`, savedAt = 0): HistoryEntry {
  return { id, text, savedAt };
}

describe("history state", () => {
  it("adds a paste as the newest, current entry", () => {
    const result = addPaste([entry("a")], '{"b":1}', 5, "b");

    expect(result.currentId).toBe("b");
    expect(result.entries).toEqual([entry("b", '{"b":1}', 5), entry("a")]);
  });

  it("moves an identical paste to the top instead of duplicating it", () => {
    const result = addPaste([entry("b"), entry("a")], '{"a":1}', 9, "unused");

    expect(result.currentId).toBe("a");
    expect(result.entries).toEqual([entry("a", '{"a":1}', 9), entry("b")]);
  });

  it("keeps only the newest entries", () => {
    const full = Array.from({ length: MAX_HISTORY_ENTRIES }, (_, index) => entry(`e${index}`));
    const result = addPaste(full, "new", 1, "new");

    expect(result.entries).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(result.entries[0].id).toBe("new");
    expect(result.entries.map(({ id }) => id)).not.toContain(`e${MAX_HISTORY_ENTRIES - 1}`);
  });

  it("updates an entry's text and moves it to the top", () => {
    expect(updateEntry([entry("b"), entry("a")], "a", '{"a":2}', 7)).toEqual([
      entry("a", '{"a":2}', 7),
      entry("b"),
    ]);
  });

  it("leaves entries unchanged when updating an unknown id", () => {
    const entries = [entry("a")];
    expect(updateEntry(entries, "missing", "x", 1)).toEqual(entries);
  });

  it("removes an entry", () => {
    expect(removeEntry([entry("b"), entry("a")], "b")).toEqual([entry("a")]);
  });

  it("merges newer entries ahead of older ones without duplicate text", () => {
    const merged = mergeHistory([entry("n", "same")], [entry("o1", "same"), entry("o2")]);
    expect(merged.map(({ id }) => id)).toEqual(["n", "o2"]);
  });
});
