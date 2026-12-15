import { useCallback, useEffect, useState } from "react";

export const COMPACT_VIEW_STORAGE_KEY = "zen-json-formatter.compactView";

interface Storage { getItem(key: string): string | null; setItem(key: string, value: string): void; }

/** Same storage as editor zoom: a plain on/off flag, never any JSON. */
export function readCompactView(storage: Storage = localStorage): boolean {
  try { return storage.getItem(COMPACT_VIEW_STORAGE_KEY) === "1"; }
  catch { return false; }
}

export function writeCompactView(value: boolean, storage: Storage = localStorage): void {
  try { storage.setItem(COMPACT_VIEW_STORAGE_KEY, value ? "1" : "0"); }
  catch { /* the React state stays authoritative */ }
}

/** Alt+Shift+Z (layout-independent: Option+Z types a symbol on macOS). */
export const isCompactViewShortcut = (event: Pick<KeyboardEvent, "code" | "altKey" | "shiftKey" | "ctrlKey" | "metaKey">) =>
  event.code === "KeyZ" && event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey;

/**
 * Compact view: the title bar auto-hides, the status bar goes, and the gaps shrink so the editors
 * fill the window. Remembered like the editor zoom, and toggled with Alt+Shift+Z.
 */
export function useCompactView() {
  const [compact, setCompact] = useState(readCompactView);
  const toggle = useCallback(() => {
    setCompact((current) => {
      writeCompactView(!current);
      return !current;
    });
  }, []);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isCompactViewShortcut(event)) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);
  return { compact, toggle };
}
