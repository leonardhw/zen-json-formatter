export const EDITOR_ZOOM_STORAGE_KEY = "zen-json-formatter.editorZoom";
export const DEFAULT_EDITOR_ZOOM = 100;

// Fine steps around 100%, coarser ones above 150% so 300% is a few clicks away.
const SUPPORTED_EDITOR_ZOOMS = [75, 80, 90, 100, 110, 120, 130, 140, 150, 175, 200, 250, 300];

interface ZoomStorage { getItem(key: string): string | null; setItem(key: string, value: string): void; }

export function normalizeEditorZoom(value: unknown): number {
  if (value === null || value === undefined || value === "") return DEFAULT_EDITOR_ZOOM;
  const numeric = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numeric)) return DEFAULT_EDITOR_ZOOM;
  return SUPPORTED_EDITOR_ZOOMS.reduce((best, zoom) =>
    Math.abs(zoom - numeric) < Math.abs(best - numeric) ? zoom : best);
}

export function stepEditorZoom(current: number, direction: -1 | 1): number {
  const index = SUPPORTED_EDITOR_ZOOMS.indexOf(normalizeEditorZoom(current));
  return SUPPORTED_EDITOR_ZOOMS[Math.max(0, Math.min(SUPPORTED_EDITOR_ZOOMS.length - 1, index + direction))];
}

export function readEditorZoom(storage: ZoomStorage = localStorage): number {
  try { return normalizeEditorZoom(storage.getItem(EDITOR_ZOOM_STORAGE_KEY)); }
  catch { return DEFAULT_EDITOR_ZOOM; }
}

export function writeEditorZoom(value: number, storage: ZoomStorage = localStorage): void {
  try { storage.setItem(EDITOR_ZOOM_STORAGE_KEY, String(normalizeEditorZoom(value))); }
  catch { /* in-memory React state remains authoritative */ }
}

export type EditorZoomCommand = "increase" | "decrease" | "reset";
