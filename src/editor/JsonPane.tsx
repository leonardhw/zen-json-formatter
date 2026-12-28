import { useMemo, useRef, type DragEvent } from "react";
import {
  editJsonDocument,
  getJsonDocumentText,
  prettifyJsonDocument,
  setJsonDocumentView,
  sortJsonDocument,
  type JsonDocumentState,
} from "../json/documentState";
import { sortKeysAscending, sortKeysDescending } from "../json/serializeJson";
import { maxFoldLevel } from "../json/jsonPath";
import { useDocumentFind } from "../search/useDocumentFind";
import { Icon } from "../ui/icons";
import { OverflowMenu, type MenuEntry, type MenuItem } from "../ui/OverflowMenu";
import { shortcut } from "../ui/ShortcutsSheet";
import { Toast, useCopy, useToast } from "../ui/Toast";
import { DocumentEditor, slashOpensFind } from "./DocumentEditor";
import type { EditorZoomCommand } from "./editorZoom";
import type { JsonEditorHandle } from "./JsonEditor";
import { EditTools } from "./EditTools";
import { JsonViewControl } from "./JsonViewControl";
import { documentStatus } from "./StatusBar";

export interface JsonPaneProps {
  document: JsonDocumentState;
  id: string;
  title?: string;
  fontScale?: number;
  /** Compact view: the toolbar auto-hides and the status bar is gone. */
  compact?: boolean;
  onChange: (document: JsonDocumentState) => void;
  onClose?: () => void;
  onZoomCommand?: (command: EditorZoomCommand) => void;
  onShowShortcuts?: () => void;
  /** Makes the pane title a drag handle for moving the pane. */
  onDragStart?: (event: DragEvent<HTMLElement>) => void;
  onDragEnd?: () => void;
}

function paneName(id: string, title?: string) {
  if (title) {
    return title;
  }
  const match = /^pane-(\d+)$/.exec(id);
  return match ? `Pane ${match[1]}` : "JSON";
}

/** The editor's fold chords cover levels 1–3 (VS Code's ⌘K ⌘1…). */
const FOLD_LEVEL_CHORDS = 3;

/**
 * Menu entries for folding, shared by the popup and panes. `levels` is the document's
 * deepest foldable level (`maxFoldLevel` of the shown text): "Fold to level…" lists 1…levels.
 */
export function foldMenuItems(editor: () => JsonEditorHandle | null, levels: number): MenuEntry[] {
  return [
    { label: "Fold all", icon: "chevronRight", shortcut: shortcut("Mod K Mod 0"), onSelect: () => editor()?.foldAll() },
    { label: "Unfold all", icon: "chevronDown", shortcut: shortcut("Mod K Mod J"), onSelect: () => editor()?.unfoldAll() },
    {
      label: "Fold to level…",
      icon: "chevronRight",
      disabled: levels === 0,
      submenu: Array.from({ length: levels }, (_, index): MenuItem => ({
        label: `Level ${index + 1}`,
        shortcut: index < FOLD_LEVEL_CHORDS ? shortcut(`Mod K Mod ${index + 1}`) : undefined,
        onSelect: () => editor()?.foldToLevel(index + 1),
      })),
    },
  ];
}

export function JsonPane({
  document,
  id,
  title,
  fontScale,
  compact = false,
  onChange,
  onClose,
  onZoomCommand,
  onShowShortcuts,
  onDragStart,
  onDragEnd,
}: JsonPaneProps) {
  const editorRef = useRef<JsonEditorHandle>(null);
  const name = paneName(id, title);
  const doc = useDocumentFind(getJsonDocumentText(document), document.original);
  const { toast, show } = useToast();
  const copy = useCopy(show);
  const empty = document.original.trim() === "";
  const foldLevels = useMemo(() => maxFoldLevel(doc.shownText.includes("\n") ? doc.shownText : ""), [doc.shownText]);

  const menu: MenuEntry[] = [
    {
      label: "Prettify in place",
      icon: "wand",
      disabled: empty,
      onSelect: () => onChange(prettifyJsonDocument(document)),
    },
    ...(onZoomCommand ? [
      { label: "Zoom in", icon: "plus" as const, shortcut: shortcut("Mod +"), onSelect: () => onZoomCommand("increase") },
      { label: "Zoom out", icon: "minus" as const, shortcut: shortcut("Mod −"), onSelect: () => onZoomCommand("decrease") },
    ] : []),
    "divider",
    ...foldMenuItems(() => editorRef.current, foldLevels),
    ...(onShowShortcuts || onClose ? ["divider" as const] : []),
    ...(onShowShortcuts ? [
      { label: "Keyboard shortcuts", icon: "keyboard" as const, shortcut: "?", onSelect: onShowShortcuts },
    ] : []),
    ...(onClose ? [{ label: "Close pane", icon: "close" as const, danger: true, onSelect: onClose }] : []),
  ];

  return (
    <section
      className="json-pane"
      data-view={document.view}
      data-compact={compact || undefined}
      data-filtering={doc.filtering || undefined}
      aria-label={name}
      onKeyDown={slashOpensFind(doc)}
    >
      <div className="toolbar json-pane__toolbar" aria-label={`${name} controls`}>
        {onDragStart ? (
          <span
            className="json-pane__title json-pane__title--handle"
            draggable
            title={`Drag ${name} onto another pane to swap them`}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
          >
            {name}
          </span>
        ) : (
          <span className="json-pane__title">{name}</span>
        )}
        <span className="toolbar__spacer" />
        <EditTools
          name={name}
          editor={() => editorRef.current}
          disabled={empty || doc.filtering}
          onSort={(direction) => onChange(sortJsonDocument(document, direction === "asc" ? sortKeysAscending : sortKeysDescending))}
        />
        <span className="toolbar__divider" aria-hidden="true" />
        <button
          className="icon-button"
          type="button"
          aria-label={`Find in ${name}`}
          title={`Find (${shortcut("Mod F")})`}
          aria-pressed={doc.find.open}
          onClick={() => doc.openFindBar()}
        >
          <Icon name="search" />
        </button>
        <JsonViewControl
          label={`${name} JSON view`}
          view={document.view}
          onSelect={(view) => {
            onChange(setJsonDocumentView(document, view));
            editorRef.current?.focus();
          }}
        />
        <button
          className="icon-button"
          type="button"
          aria-label="Copy pane"
          title={doc.filtering ? "Copy the matching parts" : "Copy"}
          disabled={empty}
          onClick={() => void copy(doc.copyText, doc.filtering ? "Copied matching parts" : "Copied")}
        >
          <Icon name="copy" />
        </button>
        <OverflowMenu label={`More ${name} actions`} items={menu} />
      </div>

      <DocumentEditor
        name={name}
        editorRef={editorRef}
        doc={doc}
        status={documentStatus(document)}
        fontScale={fontScale}
        compact={compact}
        onChange={(value) => onChange(editJsonDocument(document, value))}
        onPaste={(value) => onChange(prettifyJsonDocument(editJsonDocument(document, value)))}
        onZoomCommand={onZoomCommand}
        onCopyPath={(path) => void copy(path, "Copied path", path)}
      />
      <Toast toast={toast} />
    </section>
  );
}
