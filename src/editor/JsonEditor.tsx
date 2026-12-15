import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import { json } from "@codemirror/lang-json";
import { foldAll, HighlightStyle, syntaxHighlighting, unfoldAll } from "@codemirror/language";
import { EditorState, Prec, type Extension, type StateEffect } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import ReactCodeMirror from "@uiw/react-codemirror";
import { jsonPathAt, type JsonPathSegment } from "../json/jsonPath";
import type { FindRange } from "../search/findMatches";
import type { EditorZoomCommand } from "./editorZoom";
import {
  diffMarking, errorMarking, findHighlightEffects, findHighlighting, foldedPaths, foldRanges, foldToLevel, indexCommentStyling,
  restoreFoldedPaths, setDiffMarks, setErrorMark, zenFolding, type DiffLineMark, type ErrorLocation,
  type FindHighlights,
} from "./editorExtensions";

export interface JsonEditorHandle {
  focus: () => void;
  foldAll: () => void;
  unfoldAll: () => void;
  foldToLevel: (level: number) => void;
  /** Applies replacements as one undoable edit (find & replace). */
  replace: (edits: readonly { from: number; to: number; insert: string }[]) => void;
  /** The CodeMirror view, for coupling two editors (compare's synchronised scrolling). */
  view: () => EditorView | null;
}

export interface JsonEditorProps {
  ariaLabel?: string;
  autoFocus?: boolean;
  fontScale?: number;
  placeholder?: string;
  readOnly?: boolean;
  value: string;
  /** Find matches to highlight in `value`; the current one is scrolled into view. */
  highlights?: FindHighlights;
  /** Ranges to fold whenever `value` changes (the "only matching" context fields). */
  initialFolds?: readonly FindRange[];
  /** Compare: lines to colour, and where to scroll whenever `focusKey` (the selected difference) changes. */
  diffMarks?: { marks: readonly DiffLineMark[]; focus?: number; focusKey?: string };
  /** Where `value` fails to parse: the line is marked and scrolled into view. */
  error?: ErrorLocation | null;
  /** Space kept clear at the top when scrolling a match into view (the find widget). */
  topInset?: number;
  onChange?: (value: string) => void;
  onPaste?: (resultingDocument: string) => void;
  onZoomCommand?: (command: EditorZoomCommand) => void;
  /** Mod-F inside the editor; receives the selected text. */
  onFindRequest?: (selection: string) => void;
  /** Escape inside the editor (closes the find widget). Return true when handled. */
  onEscape?: () => boolean;
  /** The CodeMirror view exists (it is created a render after mount). */
  onCreated?: () => void;
  /** The JSON path at the cursor, debounced. */
  onCursorPath?: (path: JsonPathSegment[]) => void;
}

const zenHighlight = HighlightStyle.define([
  { tag: tags.propertyName, color: "var(--syntax-key)" },
  { tag: tags.string, color: "var(--syntax-string)" },
  { tag: tags.number, color: "var(--syntax-number)" },
  { tag: [tags.bool, tags.null], color: "var(--syntax-literal)" },
  { tag: [tags.punctuation, tags.separator, tags.squareBracket, tags.brace], color: "var(--syntax-punct)" },
  { tag: [tags.comment, tags.lineComment], color: "var(--muted)", fontStyle: "italic" },
]);

const CURSOR_PATH_DELAY = 120;

export const JsonEditor = forwardRef<JsonEditorHandle, JsonEditorProps>(
  function JsonEditor(
    {
      ariaLabel = "JSON editor",
      autoFocus = false,
      fontScale = 100,
      placeholder = "Paste JSON here…",
      readOnly = false,
      value,
      highlights,
      initialFolds,
      error = null,
      diffMarks,
      topInset = 0,
      onChange,
      onPaste,
      onZoomCommand,
      onFindRequest,
      onEscape,
      onCursorPath,
      onCreated,
    },
    ref,
  ) {
    const viewRef = useRef<EditorView | null>(null);
    // Latest callbacks, read by long-lived CodeMirror handlers without rebuilding extensions.
    const callbacks = useRef({ onFindRequest, onEscape, onCursorPath });
    callbacks.current = { onFindRequest, onEscape, onCursorPath };
    const cursorTimer = useRef<number | undefined>(undefined);

    const extensions = useMemo(() => {
      const configured: Extension[] = [
        json(),
        syntaxHighlighting(zenHighlight),
        zenFolding,
        findHighlighting,
        errorMarking,
        diffMarking,
        indexCommentStyling,
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
        EditorView.contentAttributes.of({ "aria-label": ariaLabel }),
        EditorView.scrollMargins.of(() => ({ top: topInset })),
        EditorView.theme({
          ".cm-content, .cm-gutters": { fontSize: `${fontScale}%` },
        }),
        Prec.highest(keymap.of([
          {
            key: "Mod-f",
            run(view) {
              const { onFindRequest: request } = callbacks.current;
              if (!request) return false;
              const { from, to } = view.state.selection.main;
              request(view.state.sliceDoc(from, to));
              return true;
            },
          },
          { key: "Escape", run: () => callbacks.current.onEscape?.() ?? false },
          // VS Code's fold chords.
          { key: "Mod-k Mod-0", run: (view) => foldAll(view) },
          { key: "Mod-k Mod-j", run: (view) => unfoldAll(view) },
          ...[1, 2, 3].map((level) => ({
            key: `Mod-k Mod-${level}`,
            run: (view: EditorView) => { foldToLevel(view, level); return true; },
          })),
        ])),
        EditorView.updateListener.of((update) => {
          if (!update.selectionSet && !update.docChanged) return;
          window.clearTimeout(cursorTimer.current);
          cursorTimer.current = window.setTimeout(() => {
            const view = viewRef.current;
            const report = callbacks.current.onCursorPath;
            if (!view || !report) return;
            report(jsonPathAt(view.state.doc.toString(), view.state.selection.main.head));
          }, CURSOR_PATH_DELAY);
        }),
        EditorView.domEventHandlers({
          keydown(event) {
            if (!onZoomCommand || !(event.ctrlKey || event.metaKey) || event.altKey) return false;
            const command = event.key === "0" ? "reset"
              : event.key === "-" ? "decrease"
              : event.key === "+" || event.key === "=" ? "increase"
              : undefined;
            if (!command) return false;
            event.preventDefault();
            onZoomCommand(command);
            return true;
          },
        }),
      ];

      if (onPaste && !readOnly) {
        configured.push(
          EditorView.domEventHandlers({
            paste(event, view) {
              const pasted = event.clipboardData?.getData("text/plain");
              if (pasted === undefined) {
                return false;
              }

              event.preventDefault();
              const selection = view.state.selection.main;
              const before = view.state.doc.sliceString(0, selection.from);
              const after = view.state.doc.sliceString(selection.to);
              onPaste(before + pasted + after);
              return true;
            },
          }),
        );
      }

      return configured;
    }, [ariaLabel, fontScale, onPaste, onZoomCommand, readOnly, topInset]);

    useImperativeHandle(ref, () => ({
      focus: () => viewRef.current?.focus(),
      foldAll: () => { if (viewRef.current) foldAll(viewRef.current); },
      unfoldAll: () => { if (viewRef.current) unfoldAll(viewRef.current); },
      foldToLevel: (level) => { if (viewRef.current) foldToLevel(viewRef.current, level); },
      replace: (edits) => { if (viewRef.current && edits.length) viewRef.current.dispatch({ changes: [...edits], userEvent: "input.replace" }); },
      view: () => viewRef.current,
    }));

    // Keep folds across view switches and prettify: the cleanup runs before CodeMirror
    // receives the new value (React runs every cleanup before any effect), so it still sees
    // the old document; the effect then re-folds the same JSON paths in the new one.
    // A one-line view (minified, or a minified paste in Original) can't fold, so the folds
    // from the last multi-line view are carried through it.
    const previous = useRef<EditorState | null>(null);
    const rememberedFolds = useRef<Set<string>>(new Set());
    useEffect(() => {
      const view = viewRef.current;
      const before = previous.current;
      if (view && before && before.doc.toString() !== view.state.doc.toString()) {
        if (before.doc.lines > 1) rememberedFolds.current = foldedPaths(before);
        if (initialFolds?.length) foldRanges(view, initialFolds);
        else restoreFoldedPaths(view, rememberedFolds.current);
      } else if (view && !before && initialFolds?.length) {
        foldRanges(view, initialFolds);
      }
      return () => {
        previous.current = viewRef.current?.state ?? null;
      };
    }, [value, initialFolds]);

    useEffect(() => {
      const view = viewRef.current;
      if (!view?.state?.doc) return;
      // Scroll to the current match only while navigating from the find widget, never while
      // the user is typing in the editor.
      view.dispatch({ effects: findHighlightEffects(view.state, highlights ?? { matches: [], current: -1 }, !view.hasFocus) });
    }, [highlights, value]);

    const errorLine = error?.line;
    const errorColumn = error?.column;
    useEffect(() => {
      const view = viewRef.current;
      if (!view?.state?.doc) return;
      const location = errorLine !== undefined && errorColumn !== undefined ? { line: errorLine, column: errorColumn } : null;
      const effects: StateEffect<unknown>[] = [setErrorMark.of(location)];
      if (location && location.line <= view.state.doc.lines) {
        effects.push(EditorView.scrollIntoView(view.state.doc.line(location.line).from, { y: "center" }));
      }
      view.dispatch({ effects });
    }, [errorLine, errorColumn, value]);

    const marks = diffMarks?.marks;
    useEffect(() => {
      const view = viewRef.current;
      if (!view?.state?.doc) return;
      view.dispatch({ effects: setDiffMarks.of(marks ?? []) });
    }, [marks, value]);

    const focusKey = diffMarks?.focusKey;
    const focusLatest = useRef(diffMarks?.focus);
    focusLatest.current = diffMarks?.focus;
    useEffect(() => {
      const view = viewRef.current;
      const focus = focusLatest.current;
      if (!view?.state?.doc || focusKey === undefined || focus === undefined || focus > view.state.doc.length) return;
      view.dispatch({ effects: EditorView.scrollIntoView(focus, { y: "center" }) });
    }, [focusKey]);

    useEffect(
      () => () => {
        window.clearTimeout(cursorTimer.current);
        viewRef.current = null;
      },
      [],
    );

    return (
      <ReactCodeMirror
        basicSetup={{
          bracketMatching: true,
          closeBrackets: !readOnly,
          foldGutter: false,
          foldKeymap: true,
          searchKeymap: false,
          highlightActiveLine: !readOnly,
          highlightActiveLineGutter: !readOnly,
          lineNumbers: true,
        }}
        extensions={extensions}
        height="100%"
        placeholder={placeholder}
        theme="none"
        value={value}
        onChange={readOnly ? undefined : onChange}
        onCreateEditor={(view) => {
          viewRef.current = view;
          if (autoFocus) {
            view.focus();
          }
          onCreated?.();
        }}
      />
    );
  },
);
