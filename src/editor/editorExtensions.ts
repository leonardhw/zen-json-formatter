import {
  codeFolding, ensureSyntaxTree, foldable, foldEffect, foldedRanges, foldGutter,
} from "@codemirror/language";
import { RangeSetBuilder, StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import {
  Decoration, EditorView, GutterMarker, MatchDecorator, ViewPlugin, gutterLineClass,
  type DecorationSet, type ViewUpdate,
} from "@codemirror/view";
import { containerPaths, summarizeFold } from "../json/jsonPath";
import type { FindRange } from "../search/findMatches";

/* ---------- Find highlights ---------- */

export interface FindHighlights {
  matches: readonly FindRange[];
  /** Index into `matches`, or -1. */
  current: number;
}

export const setFindHighlights = StateEffect.define<FindHighlights>();

const matchMark = Decoration.mark({ class: "cm-find-match" });
const currentMark = Decoration.mark({ class: "cm-find-match cm-find-match--current" });

const findField = StateField.define<{ highlights: FindHighlights; decorations: DecorationSet }>({
  create: () => ({ highlights: { matches: [], current: -1 }, decorations: Decoration.none }),
  update(value, tr) {
    for (const effect of tr.effects) {
      if (!effect.is(setFindHighlights)) continue;
      const builder = new RangeSetBuilder<Decoration>();
      const length = tr.state.doc.length;
      effect.value.matches.forEach((match, index) => {
        if (match.to <= length) builder.add(match.from, match.to, index === effect.value.current ? currentMark : matchMark);
      });
      return { highlights: effect.value, decorations: builder.finish() };
    }
    // Typing changes the document; the owner recomputes matches, so drop stale marks.
    return tr.docChanged ? { highlights: { matches: [], current: -1 }, decorations: Decoration.none } : value;
  },
  provide: (field) => EditorView.decorations.from(field, (value) => value.decorations),
});

/** Match positions as ticks beside the scrollbar (VS Code's overview ruler). */
const findTicks = ViewPlugin.fromClass(class {
  dom: HTMLElement;
  constructor(readonly view: EditorView) {
    this.dom = document.createElement("div");
    this.dom.className = "cm-find-ticks";
    this.dom.setAttribute("aria-hidden", "true");
    view.dom.appendChild(this.dom);
    this.draw();
  }
  update(update: ViewUpdate) {
    if (update.startState.field(findField) !== update.state.field(findField) || update.geometryChanged) this.draw();
  }
  draw() {
    const { highlights } = this.view.state.field(findField);
    const { doc } = this.view.state;
    const lines = Math.max(doc.lines, 1);
    const seen = new Set<number>();
    const ticks: HTMLElement[] = [];
    highlights.matches.forEach((match, index) => {
      if (match.to > doc.length) return;
      const percent = Math.round(((doc.lineAt(match.from).number - 1) / lines) * 1000) / 10;
      const current = index === highlights.current;
      if (seen.has(percent) && !current) return;
      seen.add(percent);
      const tick = document.createElement("span");
      tick.className = current ? "cm-find-tick cm-find-tick--current" : "cm-find-tick";
      tick.style.top = `${percent}%`;
      ticks.push(tick);
    });
    this.dom.replaceChildren(...ticks);
  }
  destroy() {
    this.dom.remove();
  }
});

export const findHighlighting: Extension = [findField, findTicks];

/** Mutes the `// [n]` index comments of the "only matching" view (JSON has no comment syntax). */
const indexComments = new MatchDecorator({
  regexp: /\/\/ \[\d+\]/g,
  decoration: Decoration.mark({ class: "cm-index-comment" }),
});

export const indexCommentStyling: Extension = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  constructor(view: EditorView) {
    this.decorations = indexComments.createDeco(view);
  }
  update(update: ViewUpdate) {
    this.decorations = indexComments.updateDeco(update, this.decorations);
  }
}, { decorations: (plugin) => plugin.decorations });

/** Effects that highlight the matches and scroll the current one into view. */
export function findHighlightEffects(state: EditorState, highlights: FindHighlights, scroll: boolean): StateEffect<unknown>[] {
  const effects: StateEffect<unknown>[] = [setFindHighlights.of(highlights)];
  const current = highlights.matches[highlights.current];
  if (scroll && current && current.to <= state.doc.length) effects.push(EditorView.scrollIntoView(current.from, { y: "center" }));
  return effects;
}

/* ---------- Invalid JSON: the error line ---------- */

export interface ErrorLocation {
  /** One-based, as `describeJsonError` reports them. */
  line: number;
  column: number;
}

export const setErrorMark = StateEffect.define<ErrorLocation | null>();

const isWord = (char: string) => /[\w.+-]/.test(char);

/** The token at a one-based column: a whole string, a word/number, or one character. */
export function errorTokenRange(lineText: string, column: number): { from: number; to: number } | null {
  if (lineText.trim() === "") return null;
  let from = Math.min(Math.max(column - 1, 0), lineText.length);
  if (from === lineText.length) from = lineText.trimEnd().length - 1;
  const char = lineText[from];
  let to = from + 1;
  if (char === '"') {
    while (to < lineText.length && lineText[to] !== '"') to += lineText[to] === "\\" ? 2 : 1;
    to = Math.min(to + 1, lineText.length);
  } else if (isWord(char)) {
    while (to < lineText.length && isWord(lineText[to])) to += 1;
  }
  return { from, to };
}

const errorLine = Decoration.line({ class: "cm-error-line" });
const errorToken = Decoration.mark({ class: "cm-error-token" });
const errorGutter = new class extends GutterMarker {
  elementClass = "cm-error-gutter";
}();

const errorField = StateField.define<{ decorations: DecorationSet; line: number }>({
  create: () => ({ decorations: Decoration.none, line: 0 }),
  update(value, tr) {
    for (const effect of tr.effects) {
      if (!effect.is(setErrorMark)) continue;
      const location = effect.value;
      if (!location || location.line < 1 || location.line > tr.state.doc.lines) {
        return { decorations: Decoration.none, line: 0 };
      }
      const line = tr.state.doc.line(location.line);
      const token = errorTokenRange(line.text, location.column);
      const builder = new RangeSetBuilder<Decoration>();
      builder.add(line.from, line.from, errorLine);
      if (token) builder.add(line.from + token.from, line.from + token.to, errorToken);
      return { decorations: builder.finish(), line: location.line };
    }
    // The error belongs to the text that was parsed; any edit makes it stale.
    return tr.docChanged ? { decorations: Decoration.none, line: 0 } : value;
  },
  provide: (field) => [
    EditorView.decorations.from(field, (value) => value.decorations),
    gutterLineClass.compute([field], (state) => {
      const { line } = state.field(field);
      if (!line) return new RangeSetBuilder<GutterMarker>().finish();
      const builder = new RangeSetBuilder<GutterMarker>();
      const from = state.doc.line(line).from;
      builder.add(from, from, errorGutter);
      return builder.finish();
    }),
  ],
});

/** Figma "Popup / Invalid JSON": danger-soft line, underlined token, alert icon in the gutter. */
export const errorMarking: Extension = errorField;

/* ---------- Compare: difference lines ---------- */

export interface DiffLineMark {
  from: number;
  to: number;
  /** `cm-diff-line--<kind>`: type, value, added, removed. */
  kind: string;
  selected: boolean;
}

export const setDiffMarks = StateEffect.define<readonly DiffLineMark[]>();

function diffDecorations(state: EditorState, marks: readonly DiffLineMark[]): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  let lastLine = 0;
  for (const mark of marks) {
    if (mark.to > state.doc.length) continue;
    const first = state.doc.lineAt(mark.from).number;
    const last = state.doc.lineAt(mark.to).number;
    for (let number = Math.max(first, lastLine + 1); number <= last; number += 1) {
      const classes = ["cm-diff-line", `cm-diff-line--${mark.kind}`];
      if (mark.selected) {
        classes.push("cm-diff-line--selected");
        if (number === first) classes.push("cm-diff-line--selected-first");
        if (number === last) classes.push("cm-diff-line--selected-last");
      }
      builder.add(state.doc.line(number).from, state.doc.line(number).from, Decoration.line({ class: classes.join(" ") }));
      lastLine = number;
    }
  }
  return builder.finish();
}

const diffField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setDiffMarks)) return diffDecorations(tr.state, effect.value);
    }
    // Keep the marks on their lines while the user types; the comparison refreshes shortly.
    return value.map(tr.changes);
  },
  provide: (field) => EditorView.decorations.from(field),
});

/** Whole-line backgrounds for compare differences (Figma "Compare"), the selected one outlined. */
export const diffMarking: Extension = diffField;

/* ---------- Folding ---------- */

const SVG_NS = "http://www.w3.org/2000/svg";

function chevron(open: boolean): HTMLElement {
  const marker = document.createElement("span");
  marker.className = `cm-zen-fold-marker${open ? "" : " cm-zen-fold-marker--folded"}`;
  marker.title = open ? "Fold" : "Unfold";
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", "M6 4l4 4-4 4");
  svg.appendChild(path);
  marker.appendChild(svg);
  return marker;
}

/** VS Code-style folding: chevrons that show on gutter hover, `{…} 4 keys` placeholders. */
export const zenFolding: Extension = [
  codeFolding({
    preparePlaceholder: (state, range) =>
      summarizeFold(state.sliceDoc(range.from - 1, range.from), state.sliceDoc(range.from, range.to)),
    placeholderDOM(_view, onclick, prepared) {
      const element = document.createElement("span");
      element.className = "cm-zen-fold-placeholder";
      element.title = "Unfold";
      element.textContent = `… ${prepared as string}`;
      element.onclick = onclick;
      return element;
    },
  }),
  foldGutter({ markerDOM: chevron }),
];

function foldableRanges(state: EditorState): FindRange[] {
  ensureSyntaxTree(state, state.doc.length, 500);
  const ranges: FindRange[] = [];
  for (let number = 1; number <= state.doc.lines; number += 1) {
    const line = state.doc.line(number);
    const range = foldable(state, line.from, line.to);
    if (range) ranges.push(range);
  }
  return ranges;
}

/** Folds every block nested `level` deep or deeper (level 1 = children of the root). */
export function foldToLevel(view: EditorView, level: number): void {
  const effects: StateEffect<unknown>[] = [];
  const open: number[] = []; // `to` of the enclosing ranges
  let skipUntil = -1;
  for (const range of foldableRanges(view.state)) {
    while (open.length && open.at(-1)! < range.from) open.pop();
    const depth = open.length;
    open.push(range.to);
    if (range.from < skipUntil || depth < level) continue;
    effects.push(foldEffect.of(range));
    skipUntil = range.to;
  }
  if (effects.length) view.dispatch({ effects });
}

/** The JSON paths of folded blocks, so they can be folded again after the text is replaced. */
export function foldedPaths(state: EditorState): Set<string> {
  const paths = new Set<string>();
  const folded = foldedRanges(state);
  if (folded.size === 0) return paths;
  const byOffset = containerPaths(state.doc.toString());
  folded.between(0, state.doc.length, (from) => {
    const path = byOffset.get(from - 1);
    if (path !== undefined) paths.add(path);
  });
  return paths;
}

/** Folds the blocks whose JSON path is in `paths` (after a view switch or prettify). */
export function restoreFoldedPaths(view: EditorView, paths: ReadonlySet<string>): void {
  if (paths.size === 0) return;
  const byOffset = containerPaths(view.state.doc.toString());
  const effects = foldableRanges(view.state)
    .filter((range) => paths.has(byOffset.get(range.from - 1) ?? ""))
    .map((range) => foldEffect.of(range));
  if (effects.length) view.dispatch({ effects });
}

/** Folds explicit ranges (the "only matching" context siblings). */
export function foldRanges(view: EditorView, ranges: readonly FindRange[]): void {
  const length = view.state.doc.length;
  const effects = ranges.filter((range) => range.to <= length).map((range) => foldEffect.of(range));
  if (effects.length) view.dispatch({ effects });
}
