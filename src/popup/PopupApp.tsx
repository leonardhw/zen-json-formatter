import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DocumentEditor, slashOpensFind } from "../editor/DocumentEditor";
import type { JsonEditorHandle } from "../editor/JsonEditor";
import { EditTools } from "../editor/EditTools";
import { foldMenuItems } from "../editor/JsonPane";
import { JsonViewControl } from "../editor/JsonViewControl";
import { DEFAULT_EDITOR_ZOOM, stepEditorZoom } from "../editor/editorZoom";
import { documentStatus, type DocumentStatus } from "../editor/StatusBar";
import { useEditorZoom } from "../editor/useEditorZoom";
import { HistoryPanel } from "../history/HistoryPanel";
import type { HistoryStore } from "../history/historyStore";
import { usePasteHistory } from "../history/usePasteHistory";
import {
  createJsonDocument,
  editJsonDocument,
  getJsonDocumentText,
  prettifyJsonDocument,
  setJsonDocumentView,
  sortJsonDocument,
} from "../json/documentState";
import { sortKeysAscending, sortKeysDescending } from "../json/serializeJson";
import { maxFoldLevel } from "../json/jsonPath";
import { useDocumentFind } from "../search/useDocumentFind";
import { themeMenuItem, useColorTheme } from "../theme/useColorTheme";
import { useCompactView } from "../ui/compactView";
import { Icon } from "../ui/icons";
import { OverflowMenu, type MenuEntry } from "../ui/OverflowMenu";
import { ShortcutsSheet, shortcut } from "../ui/ShortcutsSheet";
import { Toast, useCopy, useToast } from "../ui/Toast";
import { useShortcutsKey } from "../ui/useShortcutsKey";
import { Wordmark } from "../ui/Wordmark";
import type { WorkspaceLaunch } from "../workspace/launch";

export interface PopupAppProps {
  openWorkspace?: (launch: WorkspaceLaunch) => Promise<void>;
  historyStore?: HistoryStore;
}

export function PopupApp({ openWorkspace, historyStore }: PopupAppProps) {
  const editorRef = useRef<JsonEditorHandle>(null);
  const copyResetTimer = useRef<number | undefined>(undefined);
  const [document, setDocument] = useState(() => createJsonDocument());
  // Typing doesn't re-validate (that happens on paste or a view change), so the status is explicit.
  const [status, setStatus] = useState<DocumentStatus>({ kind: "empty" });
  const [copyLabel, setCopyLabel] = useState<"Copy" | "Copied">("Copy");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const { zoom, updateZoom, handleZoomCommand } = useEditorZoom();
  const theme = useColorTheme();
  const { compact, toggle: toggleCompact } = useCompactView();
  const visibleText = getJsonDocumentText(document);
  const doc = useDocumentFind(visibleText, document.original);
  const { toast, show } = useToast();
  const copy = useCopy(show);
  useShortcutsKey(() => setShortcutsOpen(true));

  useEffect(() => {
    editorRef.current?.focus();
    return () => window.clearTimeout(copyResetTimer.current);
  }, []);

  const showDocument = useCallback((text: string) => {
    const nextDocument = createJsonDocument(text);
    setDocument(nextDocument);
    setStatus(documentStatus(nextDocument));
    setCopyLabel("Copy");
  }, []);

  const history = usePasteHistory(historyStore, showDocument);
  const { recordPaste, recordEdit, forgetCurrent } = history;

  const handlePaste = useCallback((resultingDocument: string) => {
    showDocument(resultingDocument);
    recordPaste(resultingDocument);
  }, [showDocument, recordPaste]);

  const handleChange = useCallback((nextText: string) => {
    setDocument((current) => editJsonDocument(current, nextText));
    setCopyLabel("Copy");
    setStatus(nextText.trim() === "" ? { kind: "empty" } : { kind: "edited" });
    recordEdit(nextText);
  }, [recordEdit]);

  const handleClear = useCallback(() => {
    setDocument(createJsonDocument());
    setStatus({ kind: "empty" });
    setCopyLabel("Copy");
    forgetCurrent();
    editorRef.current?.focus();
  }, [forgetCurrent]);

  const closeHistory = useCallback(() => {
    setHistoryOpen(false);
    editorRef.current?.focus();
  }, []);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(doc.copyText);
      setCopyLabel("Copied");
      window.clearTimeout(copyResetTimer.current);
      copyResetTimer.current = window.setTimeout(() => setCopyLabel("Copy"), 1600);
    } catch {
      setCopyLabel("Copy");
      show({ kind: "error", message: "Copy failed", detail: "The browser blocked clipboard access." });
    }
  }, [doc.copyText, show]);

  const empty = document.original.length === 0;
  const foldLevels = useMemo(() => maxFoldLevel(visibleText.includes("\n") ? visibleText : ""), [visibleText]);
  const menu: MenuEntry[] = [
    {
      label: "Prettify in place",
      icon: "wand",
      disabled: empty,
      onSelect: () => {
        const next = prettifyJsonDocument(document);
        setDocument(next);
        setStatus(documentStatus(next));
        editorRef.current?.focus();
      },
    },
    { label: "Compact view", icon: "minimal", shortcut: shortcut("Alt Shift Z"), checked: compact, onSelect: toggleCompact },
    { label: "Increase editor zoom", icon: "plus", shortcut: shortcut("Mod +"), onSelect: () => updateZoom(stepEditorZoom(zoom, 1)) },
    { label: "Decrease editor zoom", icon: "minus", shortcut: shortcut("Mod −"), onSelect: () => updateZoom(stepEditorZoom(zoom, -1)) },
    { label: `Reset editor zoom (${zoom}%)`, icon: "reset", shortcut: shortcut("Mod 0"), onSelect: () => updateZoom(DEFAULT_EDITOR_ZOOM) },
    "divider",
    ...foldMenuItems(() => editorRef.current, foldLevels),
    "divider",
    {
      label: "Compare JSON",
      icon: "compare",
      onSelect: () => void openWorkspace?.({ mode: "comparison", responseA: getJsonDocumentText(document) }),
    },
    ...(history.enabled ? [{ label: "Paste history", icon: "history" as const, onSelect: () => setHistoryOpen(true) }] : []),
    { label: "Clear", icon: "trash", disabled: empty, onSelect: handleClear },
    "divider",
    themeMenuItem(theme),
    { label: "Keyboard shortcuts", icon: "keyboard", shortcut: "?", onSelect: () => setShortcutsOpen(true) },
  ];

  return (
    <div className="zen-frame" data-compact={compact || undefined}>
      <main className="popup-shell zen-canvas" data-compact={compact || undefined} onKeyDown={slashOpensFind(doc)}>
        {compact ? <div className="compact-reveal" aria-hidden="true" /> : null}
        <header className="toolbar popup-header">
          <Wordmark />
          <span className="toolbar__spacer" />
          <button
            className="icon-button"
            type="button"
            aria-label="Find"
            title={`Find (${shortcut("Mod F")})`}
            aria-pressed={doc.find.open}
            onClick={() => doc.openFindBar()}
          >
            <Icon name="search" />
          </button>
          <EditTools
            name="Popup"
            editor={() => editorRef.current}
            disabled={empty || doc.filtering}
            onSort={(direction) => {
              const next = sortJsonDocument(document, direction === "asc" ? sortKeysAscending : sortKeysDescending);
              setDocument(next);
              setStatus(documentStatus(next));
              editorRef.current?.focus();
            }}
          />
          <span className="toolbar__divider" aria-hidden="true" />
          <JsonViewControl
            view={document.view}
            onSelect={(view) => {
              setDocument((current) => setJsonDocumentView(current, view));
              editorRef.current?.focus();
            }}
          />
          <button
            className="icon-button"
            type="button"
            aria-label={copyLabel}
            title={doc.filtering ? "Copy the matching parts" : "Copy"}
            disabled={empty}
            onClick={handleCopy}
          >
            <Icon name={copyLabel === "Copied" ? "check" : "copy"} />
          </button>
          <OverflowMenu label="More actions" items={menu} />
          <span className="toolbar__divider" aria-hidden="true" />
          <button
            className="icon-button"
            type="button"
            aria-label="Open workspace"
            title="Open in a multi-pane workspace tab"
            onClick={() => void openWorkspace?.({ mode: "panes", source: document.original })}
          >
            <Icon name="open" />
          </button>
        </header>

        <section className="editor-panel" aria-label="JSON formatting workspace">
          <DocumentEditor
            name="Popup"
            ariaLabel="JSON editor"
            breadcrumb={false}
            editorRef={editorRef}
            doc={doc}
            status={status}
            autoFocus
            fontScale={zoom}
            compact={compact}
            onChange={handleChange}
            onPaste={handlePaste}
            onZoomCommand={handleZoomCommand}
            onCopyPath={(path) => void copy(path, "Copied path", path)}
          />
          {empty && !doc.find.open ? (
            <div className="empty-hint" aria-hidden="true">
              <span className="empty-hint__mark">{"{ }"}</span>
              <p className="empty-hint__title">Paste JSON to format it</p>
              <p className="empty-hint__body">
                Format, search and compare. Press {shortcut("Mod V")} to paste; stringified JSON is unwrapped too.
              </p>
              <p className="empty-hint__pill"><Icon name="check" />Nothing leaves your device · no permissions</p>
            </div>
          ) : null}
        </section>

        {historyOpen && (
          <HistoryPanel
            remember={history.remember}
            entries={history.entries}
            unavailable={history.unavailable}
            now={Date.now()}
            onRememberChange={(remember) => history.setRemember(remember, document.original)}
            onSelect={(id) => {
              const text = history.select(id);
              if (text !== undefined) showDocument(text);
              closeHistory();
            }}
            onRemove={history.remove}
            onClearAll={history.clearAll}
            onClose={closeHistory}
          />
        )}
        {shortcutsOpen ? <ShortcutsSheet onClose={() => setShortcutsOpen(false)} /> : null}
        <Toast toast={toast} />
      </main>
    </div>
  );
}
