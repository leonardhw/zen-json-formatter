import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { JsonEditor, type JsonEditorHandle } from "../editor/JsonEditor";
import type { EditorZoomCommand } from "../editor/editorZoom";
import { StatusBar, type DocumentStatus } from "../editor/StatusBar";
import { Icon } from "../ui/icons";
import { Toast, useCopy, useToast } from "../ui/Toast";
import { useElementHeight } from "../ui/useElementHeight";
import { useMediaQuery } from "../ui/useMediaQuery";
import { PaneGrid } from "../workspace/PaneGrid";
import type { WorkspacePane } from "../workspace/paneState";
import { ComparisonResults } from "./ComparisonResults";
import {
  clearComparisonSide,
  editComparisonSide,
  pasteComparisonSide,
  prettifyComparisonSide,
  refreshComparison,
  visibleDifferences,
  type ComparisonState,
} from "./comparisonState";
import {
  compareTracks, editorsTracks, readCompareSplit, resetCompareSplit, resetEditorsShare, resizeCompareSplit,
  resizeEditorsShare, writeCompareSplit,
} from "./compareSplit";
import { sideMarks } from "./diffMarks";
import { PaneLoader } from "./PaneLoader";
import { lineAnchors } from "./scrollSync";
import { useScrollSync } from "./useScrollSync";
import type { ComparisonSide } from "./types";

/** Below this width Response A and B stack (same breakpoint as the CSS). */
const STACKED_QUERY = "(max-width: 760px)";

/** Edits settle for this long before both sides are parsed and compared again. */
export const COMPARE_DELAY_MS = 200;

export interface ComparisonWorkspaceProps {
  state: ComparisonState;
  onChange: Dispatch<SetStateAction<ComparisonState>>;
  panes: WorkspacePane[];
  zoom: number;
  onZoomCommand: (command: EditorZoomCommand) => void;
  /** Leaves compare mode for the panes. */
  onBack: () => void;
}

const sideName = (side: ComparisonSide) => `Response ${side.toUpperCase()}`;

/** Compare (Figma "Compare"): two editable responses with their differences marked, the list below. */
export function ComparisonWorkspace({ state, onChange, panes, zoom, onZoomCommand, onBack }: ComparisonWorkspaceProps) {
  const { toast, show } = useToast();
  const copy = useCopy(show);
  const stacked = useMediaQuery(STACKED_QUERY);
  const shell = useRef<HTMLElement>(null);
  const height = useElementHeight(shell);
  const [split, setSplit] = useState(readCompareSplit);
  useEffect(() => writeCompareSplit(split), [split]);
  const editors = { a: useRef<JsonEditorHandle>(null), b: useRef<JsonEditorHandle>(null) };
  const anchors = useMemo(() => lineAnchors(state.a, state.b), [state.a, state.b]);
  const [viewsCreated, setViewsCreated] = useState(0);
  useScrollSync(editors.a, editors.b, anchors, viewsCreated);

  // Live comparison: no separate Compare step, the result follows the text.
  useEffect(() => {
    const timer = window.setTimeout(() => onChange(refreshComparison), COMPARE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [state.a, state.b, onChange]);

  // Recomputed only when the text, the result, the filter or the selection change.
  const { a, b, result, hiddenKinds, selectedDifferenceId } = state;
  const marksA = useMemo(() => sideMarks(a, visibleDifferences({ ...state, result, hiddenKinds }), selectedDifferenceId, "a"),
    [a, result, hiddenKinds, selectedDifferenceId]);
  const marksB = useMemo(() => sideMarks(b, visibleDifferences({ ...state, result, hiddenKinds }), selectedDifferenceId, "b"),
    [b, result, hiddenKinds, selectedDifferenceId]);
  // A selected difference scrolls the side that has it; synchronised scrolling brings the other along.
  const selected = result?.differences.find((item) => item.id === selectedDifferenceId);
  const leading: ComparisonSide = selected?.missingFrom === "a" ? "b" : "a";

  // Ask in the event handler, not inside the updater: React may run updaters more than once.
  const load = (side: ComparisonSide, text: string, label: string) => {
    if (state[side].trim() !== "" && !window.confirm(`Replace ${sideName(side)} with ${label}?`)) return;
    onChange((current) => editComparisonSide(current, side, text));
  };

  const sidePanel = (name: ComparisonSide, marks: typeof marksA) => {
    const text = state[name];
    const error = state.errors.find((item) => item.side === name);
    const status: DocumentStatus = error ? { kind: "invalid", error }
      : text.trim() === "" ? { kind: "empty" } : { kind: "valid" };
    return (
      <section className="comparison-side" aria-label={sideName(name)}>
        <header className="comparison-side__header">
          <strong className="comparison-side__title">{sideName(name)}</strong>
          <span className="toolbar__spacer" />
          <PaneLoader side={name} panes={panes} onLoad={(loaded, label) => load(name, loaded, label)} />
          <button className="icon-button" type="button" disabled={text.trim() === ""}
            aria-label={`Prettify ${sideName(name)}`} title="Prettify"
            onClick={() => onChange((current) => prettifyComparisonSide(current, name))}><Icon name="wand" /></button>
          <button className="icon-button" type="button" disabled={text.trim() === ""}
            aria-label={`Copy ${sideName(name)}`} title="Copy"
            onClick={() => void copy(text, `Copied ${sideName(name)}`)}><Icon name="copy" /></button>
          <button className="icon-button" type="button" disabled={text === ""}
            aria-label={`Clear ${sideName(name)}`} title="Clear"
            onClick={() => onChange((current) => clearComparisonSide(current, name))}><Icon name="close" /></button>
        </header>
        <div className="comparison-side__editor">
          <JsonEditor
            ref={editors[name]}
            onCreated={() => setViewsCreated((count) => count + 1)}
            ariaLabel={`${sideName(name)} JSON editor`}
            placeholder={`Paste ${sideName(name)}…`}
            fontScale={zoom}
            value={text}
            error={error?.line && error.column ? { line: error.line, column: error.column } : null}
            diffMarks={{ marks: marks.marks, focus: marks.focus, focusKey: name === leading ? selectedDifferenceId : undefined }}
            onChange={(next) => onChange((current) => editComparisonSide(current, name, next))}
            onPaste={(next) => onChange((current) => pasteComparisonSide(current, name, next))}
            onZoomCommand={onZoomCommand}
          />
        </div>
        <StatusBar status={status} size={new Blob([text]).size} path={null} onCopyPath={() => undefined} />
      </section>
    );
  };

  return (
    <section ref={shell} className="comparison-workspace" aria-label="JSON comparison workspace">
      {/* Two levels of the workspace's pane grid: the editors above the list, Response A beside B. */}
      <PaneGrid
        layout={editorsTracks(split, height, stacked)}
        paneIds={["editors", "results"]}
        label="Compare"
        dividerLabel={() => "Resize the editors and the differences list"}
        renderPane={(id) => id === "results" ? <ComparisonResults state={state} onChange={onChange} onBack={onBack} /> : (
          <PaneGrid
            layout={compareTracks(split, stacked)}
            paneIds={["a", "b"]}
            label="Responses"
            dividerLabel={() => "Resize Response A and Response B"}
            renderPane={(side) => side === "a" ? sidePanel("a", marksA) : sidePanel("b", marksB)}
            onResize={(divider, position) => setSplit((current) => resizeCompareSplit(current, stacked, divider, position))}
            onResetDivider={() => setSplit((current) => resetCompareSplit(current, stacked))}
          />
        )}
        onResize={(divider, position) => setSplit((current) => resizeEditorsShare(current, divider, position, height, stacked))}
        onResetDivider={() => setSplit(resetEditorsShare)}
      />
      <Toast toast={toast} />
    </section>
  );
}
