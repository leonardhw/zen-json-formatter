import { useRef, useState, type DragEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import {
  paneDividers,
  paneRects,
  type PaneDivider,
  type PaneRect,
  type PaneSizes,
} from "./paneLayout";

const PANE_DRAG_TYPE = "application/x-zen-json-pane";
const DEFAULT_HALF_GAP_PX = 3;
const KEYBOARD_STEP = 0.02;

export interface PaneDragHandlers {
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
}

export interface PaneGridProps {
  layout: PaneSizes;
  paneIds: string[];
  renderPane: (id: string, drag: PaneDragHandlers | undefined) => ReactNode;
  onResize: (divider: PaneDivider, position: number) => void;
  /** Double-click on a divider. */
  onResetDivider?: (divider: PaneDivider) => void;
  /** Without it, panes cannot be dragged onto each other. */
  onMove?: (fromId: string, toId: string) => void;
  label?: string;
  /** Half the gap between panes in px (compact view closes it up). */
  halfGap?: number;
  /** Names the dividers, e.g. "Resize Response A and Response B". */
  dividerLabel?: (divider: PaneDivider) => string;
}

/** Percent offset of an edge, pulled in by half the gap unless it touches the grid's border. */
function edge(fraction: number, halfGap: number) {
  const inset = fraction > 0 && fraction < 1 ? halfGap : 0;
  return { percent: fraction * 100, inset };
}

function rectStyle({ x, y, width, height }: PaneRect, halfGap: number) {
  const [left, right, top, bottom] = [edge(x, halfGap), edge(x + width, halfGap), edge(y, halfGap), edge(y + height, halfGap)];
  return {
    left: `calc(${left.percent}% + ${left.inset}px)`,
    width: `calc(${right.percent - left.percent}% - ${left.inset + right.inset}px)`,
    top: `calc(${top.percent}% + ${top.inset}px)`,
    height: `calc(${bottom.percent - top.percent}% - ${top.inset + bottom.inset}px)`,
  };
}

function dividerLabel(divider: PaneDivider) {
  return divider.kind === "column"
    ? `Resize columns ${divider.index + 1} and ${divider.index + 2}`
    : `Resize rows in column ${divider.column + 1}`;
}

export function PaneGrid({
  layout, paneIds, renderPane, onResize, onResetDivider, onMove, label = "JSON panes", halfGap = DEFAULT_HALF_GAP_PX, dividerLabel: nameDivider = dividerLabel,
}: PaneGridProps) {
  const gridRef = useRef<HTMLElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const rects = paneRects(layout);
  const movable = onMove !== undefined && paneIds.length > 1;
  // Render slots in a fixed order and move them only through their style, so
  // swapping panes never re-inserts DOM nodes (which resets editor scroll).
  const slots = paneIds
    .map((id, index) => ({ id, rect: rects[index] }))
    .sort((a, b) => a.id.localeCompare(b.id));

  const endDrag = () => {
    setDragging(null);
    setDropTarget(null);
  };

  const dragHandlers = (id: string): PaneDragHandlers => ({
    onDragStart: (event) => {
      event.dataTransfer.setData(PANE_DRAG_TYPE, id);
      event.dataTransfer.effectAllowed = "move";
      setDragging(id);
    },
    onDragEnd: endDrag,
  });

  // Capture-phase handlers so a pane drop never reaches the editor underneath.
  // Other drags (text, files) pass through untouched.
  const dropHandlers = (id: string) => ({
    onDragOverCapture: (event: DragEvent<HTMLElement>) => {
      if (!dragging) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "move";
      setDropTarget(id);
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
        setDropTarget((current) => (current === id ? null : current));
      }
    },
    onDropCapture: (event: DragEvent<HTMLElement>) => {
      if (!dragging) return;
      event.preventDefault();
      event.stopPropagation();
      onMove?.(dragging, id);
      endDrag();
    },
  });

  const resizeFromPointer = (event: PointerEvent<HTMLElement>, divider: PaneDivider) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = gridRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    onResize(divider, divider.kind === "column"
      ? (event.clientX - box.left) / box.width
      : (event.clientY - box.top) / box.height);
  };

  const resizeFromKeyboard = (
    event: KeyboardEvent<HTMLElement>,
    divider: PaneDivider,
    position: number,
  ) => {
    const [back, forward] = divider.kind === "column"
      ? ["ArrowLeft", "ArrowRight"]
      : ["ArrowUp", "ArrowDown"];
    const direction = event.key === back ? -1 : event.key === forward ? 1 : 0;
    if (direction === 0) return;
    event.preventDefault();
    onResize(divider, position + direction * KEYBOARD_STEP);
  };

  return (
    <section ref={gridRef} className="pane-grid" data-testid="pane-grid" aria-label={label}>
      {slots.map(({ id, rect }) => (
        <div
          key={id}
          className="pane-slot"
          data-pane-id={id}
          data-drop-target={dropTarget === id && dragging !== id ? "" : undefined}
          data-dragging={dragging === id ? "" : undefined}
          style={rectStyle(rect, halfGap)}
          {...(movable ? dropHandlers(id) : {})}
        >
          {renderPane(id, movable ? dragHandlers(id) : undefined)}
        </div>
      ))}
      {paneDividers(layout).map(({ divider, position, x, width }) => {
        const vertical = divider.kind === "column";
        return (
          <div
            key={vertical ? `column-${divider.index}` : `row-${divider.column}-${divider.index}`}
            className={`pane-divider pane-divider--${vertical ? "column" : "row"}`}
            role="separator"
            tabIndex={0}
            aria-label={nameDivider(divider)}
            title="Drag to resize, double-click to reset"
            aria-orientation={vertical ? "vertical" : "horizontal"}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(position * 100)}
            style={vertical
              ? { left: `${position * 100}%` }
              : { top: `${position * 100}%`, left: `${x * 100}%`, width: `${width * 100}%` }}
            onPointerDown={(event) => {
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={(event) => resizeFromPointer(event, divider)}
            onKeyDown={(event) => resizeFromKeyboard(event, divider, position)}
            onDoubleClick={onResetDivider ? () => onResetDivider(divider) : undefined}
          />
        );
      })}
    </section>
  );
}
