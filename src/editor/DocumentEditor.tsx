import { useMemo, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import type { JsonPathSegment } from "../json/jsonPath";
import { FindWidget } from "../search/FindWidget";
import { closeFind } from "../search/findState";
import type { DocumentFind } from "../search/useDocumentFind";
import { Breadcrumb } from "./Breadcrumb";
import type { EditorZoomCommand } from "./editorZoom";
import { JsonEditor, type JsonEditorHandle } from "./JsonEditor";
import { StatusBar, type DocumentStatus } from "./StatusBar";

export interface DocumentEditorProps {
  /** Names the document for assistive tech ("Pane 1", "Popup"). */
  name: string;
  editorRef: RefObject<JsonEditorHandle | null>;
  doc: DocumentFind;
  status: DocumentStatus;
  autoFocus?: boolean;
  fontScale?: number;
  ariaLabel?: string;
  placeholder?: string;
  /** The path breadcrumb above the editor (panes have one, the popup does not). */
  breadcrumb?: boolean;
  onChange: (value: string) => void;
  onPaste: (resultingDocument: string) => void;
  onZoomCommand?: (command: EditorZoomCommand) => void;
  onCopyPath: (path: string) => void;
}

/** "/" opens find when focus is in the pane or popup but not in a text field. */
export function slashOpensFind(doc: DocumentFind) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "/" || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable='true']")) return;
    event.preventDefault();
    doc.openFindBar();
  };
}

/** Space the find widget covers: one row, or two with the banner / regex error. */
const FIND_INSET = 48;
const FIND_INSET_TALL = 82;
/** Filtering adds the "Find in results" row (38px) to the one-row-plus-banner height. */
const FIND_INSET_FILTERING = 108;

/** Breadcrumb + editor with the find widget + status bar: one document, as in VS Code. */
export function DocumentEditor({
  name, editorRef, doc, status, autoFocus, fontScale, ariaLabel, placeholder, breadcrumb = true,
  onChange, onPaste, onZoomCommand, onCopyPath,
}: DocumentEditorProps) {
  const [cursorPath, setCursorPath] = useState<JsonPathSegment[]>([]);
  const size = useMemo(() => new Blob([doc.shownText]).size, [doc.shownText]);
  const findOpen = doc.find.open;
  const findTall = doc.filtering || doc.result.status === "invalid"
    || (doc.find.onlyMatching && doc.filter.status === "invalid");
  const inset = !findOpen ? 0 : doc.filtering ? FIND_INSET_FILTERING : findTall ? FIND_INSET_TALL : FIND_INSET;
  const showMatch = findOpen && doc.activeCurrent >= 0 && doc.matchPath !== null;
  const path = showMatch ? doc.matchPath : cursorPath;

  return (
    <div className="document" data-breadcrumb={breadcrumb || undefined}>
      {breadcrumb ? <Breadcrumb path={path ?? []} onCopyPath={onCopyPath} /> : null}
      <div
        className="document__editor"
        data-find-open={findOpen || undefined}
        style={{ "--find-inset": `${inset}px` } as CSSProperties}
      >
        <JsonEditor
          ref={editorRef}
          ariaLabel={ariaLabel ?? `${name} JSON editor`}
          autoFocus={autoFocus}
          fontScale={fontScale}
          placeholder={placeholder}
          readOnly={doc.filtering}
          value={doc.shownText}
          highlights={doc.highlights}
          initialFolds={doc.folds}
          error={status.kind === "invalid" && status.error.line && status.error.column
            ? { line: status.error.line, column: status.error.column } : null}
          topInset={inset}
          onChange={onChange}
          onPaste={onPaste}
          onZoomCommand={onZoomCommand}
          onFindRequest={(selection) => doc.openFindBar(selection)}
          onEscape={findOpen ? () => {
            doc.setFind(closeFind);
            return true;
          } : undefined}
          onCursorPath={setCursorPath}
        />
        {findOpen ? (
          <FindWidget label={name} doc={doc} onClose={() => editorRef.current?.focus()} />
        ) : null}
      </div>
      <StatusBar
        status={status}
        size={size}
        path={path}
        match={showMatch ? { index: doc.activeCurrent, total: doc.activeCount } : undefined}
        onCopyPath={onCopyPath}
      />
    </div>
  );
}
