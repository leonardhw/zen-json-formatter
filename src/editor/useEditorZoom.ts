import { useCallback, useState } from "react";
import {
  DEFAULT_EDITOR_ZOOM,
  normalizeEditorZoom,
  readEditorZoom,
  stepEditorZoom,
  writeEditorZoom,
  type EditorZoomCommand,
} from "./editorZoom";

export interface EditorZoom {
  zoom: number;
  updateZoom: (next: number) => void;
  handleZoomCommand: (command: EditorZoomCommand) => void;
}

export function useEditorZoom(): EditorZoom {
  const [zoom, setZoom] = useState(readEditorZoom);

  const updateZoom = useCallback((next: number) => {
    const normalized = normalizeEditorZoom(next);
    setZoom(normalized);
    writeEditorZoom(normalized);
  }, []);

  const handleZoomCommand = useCallback((command: EditorZoomCommand) => {
    setZoom((current) => {
      const next =
        command === "reset"
          ? DEFAULT_EDITOR_ZOOM
          : stepEditorZoom(current, command === "increase" ? 1 : -1);
      writeEditorZoom(next);
      return next;
    });
  }, []);

  return { zoom, updateZoom, handleZoomCommand };
}
