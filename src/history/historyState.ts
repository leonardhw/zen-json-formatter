export const MAX_HISTORY_ENTRIES = 10;

export interface HistoryEntry {
  id: string;
  text: string;
  savedAt: number;
}

export function addPaste(
  entries: HistoryEntry[],
  text: string,
  now: number,
  newId: string,
): { entries: HistoryEntry[]; currentId: string } {
  const existing = entries.find((candidate) => candidate.text === text);
  const entry = { id: existing?.id ?? newId, text, savedAt: now };
  return {
    entries: [entry, ...entries.filter(({ id }) => id !== entry.id)].slice(0, MAX_HISTORY_ENTRIES),
    currentId: entry.id,
  };
}

export function updateEntry(
  entries: HistoryEntry[],
  id: string,
  text: string,
  now: number,
): HistoryEntry[] {
  if (!entries.some((candidate) => candidate.id === id)) return entries;
  return [{ id, text, savedAt: now }, ...entries.filter((candidate) => candidate.id !== id)];
}

export function removeEntry(entries: HistoryEntry[], id: string): HistoryEntry[] {
  return entries.filter((candidate) => candidate.id !== id);
}

// Used when a paste lands before the stored history finished loading.
export function mergeHistory(newer: HistoryEntry[], older: HistoryEntry[]): HistoryEntry[] {
  const kept = older.filter(
    (candidate) => !newer.some(({ id, text }) => id === candidate.id || text === candidate.text),
  );
  return [...newer, ...kept].slice(0, MAX_HISTORY_ENTRIES);
}
