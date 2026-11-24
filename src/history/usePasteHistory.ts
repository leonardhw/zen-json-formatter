import { useCallback, useEffect, useRef, useState } from "react";
import { addPaste, mergeHistory, removeEntry, updateEntry, type HistoryEntry } from "./historyState";
import type { HistoryStore } from "./historyStore";
import { readRememberPastes, writeRememberPastes } from "./rememberPastes";

export const EDIT_SAVE_DELAY_MS = 500;

export interface PasteHistory {
  enabled: boolean;
  remember: boolean;
  entries: HistoryEntry[];
  unavailable: boolean;
  setRemember(remember: boolean, currentText: string): void;
  recordPaste(text: string): void;
  recordEdit(text: string): void;
  select(id: string): string | undefined;
  remove(id: string): void;
  clearAll(): void;
  forgetCurrent(): void;
  /** Re-reads the switch and the saved entries (another page may have changed them). */
  refresh(): void;
}

/** `onRestore` receives the newest saved paste on load; the workspace passes none. */
export function usePasteHistory(
  store: HistoryStore | undefined,
  onRestore?: (text: string) => void,
): PasteHistory {
  const [remember, setRememberState] = useState(() => store !== undefined && readRememberPastes());
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const entriesRef = useRef<HistoryEntry[]>([]);
  const currentId = useRef<string | null>(null);
  const editTimer = useRef<number | undefined>(undefined);
  const pendingEdit = useRef<string | null>(null);

  const commit = useCallback((next: HistoryEntry[]) => {
    entriesRef.current = next;
    setEntries(next);
    store?.save(next).catch(() => setUnavailable(true));
  }, [store]);

  const cancelEdit = useCallback(() => {
    window.clearTimeout(editTimer.current);
    pendingEdit.current = null;
  }, []);

  const flushEdit = useCallback(() => {
    const text = pendingEdit.current;
    if (text === null) return;
    window.clearTimeout(editTimer.current);
    pendingEdit.current = null;
    if (currentId.current === null || text.trim() === "") return;
    commit(updateEntry(entriesRef.current, currentId.current, text, Date.now()));
  }, [commit]);

  // Load once per popup; restore the newest entry unless the user already pasted.
  useEffect(() => {
    if (!store || !remember) return;
    let cancelled = false;
    store.load().then(
      (loaded) => {
        if (cancelled) return;
        if (entriesRef.current.length > 0) {
          commit(mergeHistory(entriesRef.current, loaded));
          return;
        }
        entriesRef.current = loaded;
        setEntries(loaded);
        if (loaded[0] && onRestore) {
          currentId.current = loaded[0].id;
          onRestore(loaded[0].text);
        }
      },
      () => {
        if (!cancelled) setUnavailable(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => cancelEdit, [cancelEdit]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flushEdit();
    };
    window.addEventListener("pagehide", flushEdit);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flushEdit);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [flushEdit]);

  const recordPaste = useCallback((text: string) => {
    if (!remember || text.trim() === "") return;
    flushEdit();
    const result = addPaste(entriesRef.current, text, Date.now(), crypto.randomUUID());
    currentId.current = result.currentId;
    commit(result.entries);
  }, [remember, flushEdit, commit]);

  const recordEdit = useCallback((text: string) => {
    if (!remember) return;
    cancelEdit();
    pendingEdit.current = text;
    editTimer.current = window.setTimeout(flushEdit, EDIT_SAVE_DELAY_MS);
  }, [remember, cancelEdit, flushEdit]);

  const select = useCallback((id: string): string | undefined => {
    flushEdit();
    const entry = entriesRef.current.find((candidate) => candidate.id === id);
    if (!entry) return undefined;
    currentId.current = id;
    commit(updateEntry(entriesRef.current, id, entry.text, Date.now()));
    return entry.text;
  }, [flushEdit, commit]);

  const remove = useCallback((id: string) => {
    if (currentId.current === id) {
      cancelEdit();
      currentId.current = null;
    }
    commit(removeEntry(entriesRef.current, id));
  }, [cancelEdit, commit]);

  const clearAll = useCallback(() => {
    cancelEdit();
    currentId.current = null;
    entriesRef.current = [];
    setEntries([]);
    store?.clear().catch(() => setUnavailable(true));
  }, [store, cancelEdit]);

  const forgetCurrent = useCallback(() => {
    cancelEdit();
    currentId.current = null;
  }, [cancelEdit]);

  const setRemember = useCallback((next: boolean, currentText: string) => {
    writeRememberPastes(next);
    setRememberState(next);
    if (!next) {
      clearAll();
      return;
    }
    if (currentText.trim() === "") return;
    const result = addPaste(entriesRef.current, currentText, Date.now(), crypto.randomUUID());
    currentId.current = result.currentId;
    commit(result.entries);
  }, [clearAll, commit]);

  const refresh = useCallback(() => {
    if (!store) return;
    const next = readRememberPastes();
    setRememberState(next);
    if (!next) {
      entriesRef.current = [];
      setEntries([]);
      return;
    }
    store.load().then(
      (loaded) => {
        entriesRef.current = loaded;
        setEntries(loaded);
        setUnavailable(false);
      },
      () => setUnavailable(true),
    );
  }, [store]);

  return {
    enabled: store !== undefined,
    remember,
    entries,
    unavailable,
    setRemember,
    recordPaste,
    recordEdit,
    select,
    remove,
    clearAll,
    forgetCurrent,
    refresh,
  };
}
