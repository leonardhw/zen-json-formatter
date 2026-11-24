import { vi } from "vitest";
import type { HistoryEntry } from "../history/historyState";

export function memoryHistoryStore(initial: HistoryEntry[] = []) {
  let entries = initial;
  return {
    load: vi.fn(async () => entries),
    save: vi.fn(async (next: HistoryEntry[]) => {
      entries = next;
    }),
    clear: vi.fn(async () => {
      entries = [];
    }),
    get entries() {
      return entries;
    },
  };
}
