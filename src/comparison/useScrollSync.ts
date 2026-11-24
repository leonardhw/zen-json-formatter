import { useEffect, useRef, type RefObject } from "react";
import type { EditorView } from "@codemirror/view";
import type { JsonEditorHandle } from "../editor/JsonEditor";
import { mapLine, type LineAnchor } from "./scrollSync";
import type { ComparisonSide } from "./types";

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), Math.max(max, 0));

/**
 * The (fractional, 1-based) line at the top of the viewport. Uses scrollTop and CodeMirror's
 * height map rather than layout rects, so it also works before CodeMirror has measured (it
 * measures in animation frames, which a hidden tab never runs).
 */
function topLine(view: EditorView): number {
  const y = Math.max(0, view.scrollDOM.scrollTop - view.documentPadding.top);
  const block = view.lineBlockAtHeight(y);
  const fraction = block.height > 0 ? (y - block.top) / block.height : 0;
  return view.state.doc.lineAt(block.from).number + Math.min(1, Math.max(0, fraction));
}

/**
 * Synchronised scrolling for compare: whichever side scrolls (wheel, scrollbar, keys, a selected
 * difference), the other puts the corresponding line (`mapLine`) at its top; horizontal scroll
 * follows 1:1. The scroll event our own update causes is recognised and ignored (no echo loop).
 * It follows in the scroll handler itself: browsers fire scroll at most once per frame anyway,
 * and an animation-frame callback never runs in a hidden or background tab.
 */
export function useScrollSync(
  editorA: RefObject<JsonEditorHandle | null>,
  editorB: RefObject<JsonEditorHandle | null>,
  anchors: readonly LineAnchor[],
  /** Changes when an editor's view is created, so the listeners attach once both exist. */
  viewsCreated: number,
): void {
  const latest = useRef(anchors);
  latest.current = anchors;

  useEffect(() => {
    const views = { a: editorA.current?.view() ?? null, b: editorB.current?.view() ?? null };
    if (!views.a || !views.b) return;
    const expected = new Map<ComparisonSide, { top: number; left: number }>();

    const follow = (from: ComparisonSide) => {
      const to: ComparisonSide = from === "a" ? "b" : "a";
      const source = views[from]!, target = views[to]!;
      const mapped = mapLine(latest.current, topLine(source), from);
      const whole = Math.min(target.state.doc.lines, Math.max(1, Math.floor(mapped)));
      const block = target.lineBlockAt(target.state.doc.line(whole).from);
      const scroller = target.scrollDOM;
      const y = block.top + (mapped - whole) * block.height + target.documentPadding.top;
      const top = clamp(y, scroller.scrollHeight - scroller.clientHeight);
      const left = clamp(source.scrollDOM.scrollLeft, scroller.scrollWidth - scroller.clientWidth);
      if (Math.abs(top - scroller.scrollTop) < 1 && Math.abs(left - scroller.scrollLeft) < 1) return;
      expected.set(to, { top, left });
      scroller.scrollTop = top;
      scroller.scrollLeft = left;
    };

    const listeners = (["a", "b"] as const).map((side) => {
      const scroller = views[side]!.scrollDOM;
      const onScroll = () => {
        const echo = expected.get(side);
        if (echo) {
          expected.delete(side);
          if (Math.abs(scroller.scrollTop - echo.top) < 2 && Math.abs(scroller.scrollLeft - echo.left) < 2) return;
        }
        follow(side);
      };
      scroller.addEventListener("scroll", onScroll, { passive: true });
      return () => scroller.removeEventListener("scroll", onScroll);
    });
    return () => listeners.forEach((remove) => remove());
  }, [editorA, editorB, viewsCreated]);
}
