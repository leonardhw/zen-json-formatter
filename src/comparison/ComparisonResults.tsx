import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type KeyboardEvent, type SetStateAction } from "react";
import { Icon } from "../ui/icons";
import {
  DIFFERENCE_KINDS, selectAdjacentDifference, selectDifference, showDifferenceKind, swapComparisonSides,
  visibleDifferences, type ComparisonState,
} from "./comparisonState";
import type { DifferenceKind, JsonDifference } from "./jsonDiff";

const KIND_LABELS: Record<DifferenceKind, string> = { type: "Type", value: "Value", missing: "Missing" };
const ROW_HEIGHT = 44;
/** Rows rendered beyond the visible window so fast scrolling does not flash blank space. */
const OVERSCAN = 10;

/** `added` / `removed` give missing entries a colour per side (only right / only left). */
const markOf = (difference: JsonDifference) => difference.kind !== "missing" ? difference.kind
  : difference.missingFrom === "b" ? "removed" : "added";

export interface ComparisonResultsProps {
  state: ComparisonState;
  onChange: Dispatch<SetStateAction<ComparisonState>>;
  onBack: () => void;
}

function summary(state: ComparisonState): string {
  const { result, errors, a, b } = state;
  if (result) {
    const count = result.differences.length;
    return count === 0 ? "No differences: the two documents are equal"
      : `Found ${count} ${count === 1 ? "difference" : "differences"}`;
  }
  if (errors.length === 2) return "Fix both responses to compare";
  if (errors.length === 1) return `Fix Response ${errors[0].side.toUpperCase()} to compare`;
  if (a.trim() === "" || b.trim() === "") return "Paste JSON into both sides to compare";
  return "Comparing…";
}

/** The differences list (Figma "Compare" results): filter chips, 1 of N, one row per difference. */
export function ComparisonResults({ state, onChange, onBack }: ComparisonResultsProps) {
  const differences = state.result?.differences ?? [];
  const visible = visibleDifferences(state);
  const position = visible.findIndex((item) => item.id === state.selectedDifferenceId);
  const scroller = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ top: 0, height: 0 });

  const measure = () => {
    const element = scroller.current;
    if (element) setViewport({ top: element.scrollTop, height: element.clientHeight });
  };
  useLayoutEffect(() => {
    measure();
    if (typeof ResizeObserver === "undefined" || !scroller.current) return;
    const observer = new ResizeObserver(measure);
    observer.observe(scroller.current);
    return () => observer.disconnect();
  }, []);
  // Keep the selected row in view while stepping with ↑ ↓.
  useEffect(() => {
    const element = scroller.current;
    if (!element || position < 0) return;
    const top = position * ROW_HEIGHT;
    if (top < element.scrollTop) element.scrollTop = top;
    else if (top + ROW_HEIGHT > element.scrollTop + element.clientHeight) element.scrollTop = top + ROW_HEIGHT - element.clientHeight;
    measure();
  }, [position]);

  const height = viewport.height || 400;
  const start = Math.max(0, Math.floor(viewport.top / ROW_HEIGHT) - OVERSCAN);
  const end = Math.min(visible.length, Math.ceil((viewport.top + height) / ROW_HEIGHT) + OVERSCAN);
  const step = (direction: -1 | 1) => onChange((current) => selectAdjacentDifference(current, direction));
  const onListKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    step(event.key === "ArrowDown" ? 1 : -1);
  };
  const chip = (kind: DifferenceKind | "all", label: string, count: number) => {
    const pressed = kind === "all" ? state.hiddenKinds.length === 0
      : state.hiddenKinds.length === DIFFERENCE_KINDS.length - 1 && !state.hiddenKinds.includes(kind);
    return (
      <button key={kind} className="filter-chip" type="button" aria-pressed={pressed} disabled={count === 0}
        onClick={() => onChange((current) => showDifferenceKind(current, kind))}>{label} {count}</button>
    );
  };

  return (
    <section className="comparison-results" aria-label="Differences">
      <header className="comparison-results__header">
        <button className="button button--primary" type="button" aria-label="Leave Compare" title="Back to the panes" onClick={onBack}>
          <Icon name="arrowLeft" />Compare
        </button>
        <p className="comparison-results__status" role="status">{summary(state)}</p>
        {differences.length > 0 ? (
          <div className="comparison-results__filters" role="group" aria-label="Show differences">
            {chip("all", "All", differences.length)}
            {DIFFERENCE_KINDS.map((kind) =>
              chip(kind, KIND_LABELS[kind], differences.filter((item) => item.kind === kind).length))}
          </div>
        ) : null}
        <div className="comparison-results__nav">
          <button className="button" type="button" title="Swap sides" onClick={() => onChange(swapComparisonSides)}>
            <Icon name="compare" /><span className="comparison-results__swap-label">Swap sides</span>
          </button>
          {differences.length > 0 ? <>
            <span className="toolbar__divider" aria-hidden="true" />
            <span className="comparison-results__position">{visible.length ? `${position + 1} of ${visible.length}` : "0 of 0"}</span>
            <button className="icon-button" type="button" aria-label="Previous difference" title="Previous difference"
              disabled={!visible.length} onClick={() => step(-1)}><Icon name="chevronUp" /></button>
            <button className="icon-button" type="button" aria-label="Next difference" title="Next difference"
              disabled={!visible.length} onClick={() => step(1)}><Icon name="chevronDown" /></button>
          </> : null}
        </div>
      </header>
      <div className="comparison-results__scroller" ref={scroller} onScroll={measure}>
        {visible.length > 0 ? (
          <div
            className="difference-list"
            role="listbox"
            aria-label="Differences"
            aria-activedescendant={state.selectedDifferenceId}
            tabIndex={0}
            style={{ height: visible.length * ROW_HEIGHT }}
            onKeyDown={onListKey}
          >
            {visible.slice(start, end).map((difference, offset) => (
              <div
                key={difference.id}
                id={difference.id}
                className="difference-row"
                role="option"
                aria-selected={difference.id === state.selectedDifferenceId}
                style={{ top: (start + offset) * ROW_HEIGHT }}
                onClick={() => onChange((current) => selectDifference(current, difference.id))}
              >
                <span className="difference-row__badge" data-mark={markOf(difference)}>{KIND_LABELS[difference.kind]}</span>
                <code className="difference-row__path" title={difference.path}>{difference.path}</code>
                <span className="difference-row__message" title={difference.message}>{difference.message}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
