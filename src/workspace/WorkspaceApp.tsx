import { useEffect, useRef, useState, type FocusEvent } from "react";
import { ComparisonWorkspace } from "../comparison/ComparisonWorkspace";
import { createComparisonState } from "../comparison/comparisonState";
import { JsonPane } from "../editor/JsonPane";
import { DEFAULT_EDITOR_ZOOM, stepEditorZoom } from "../editor/editorZoom";
import { useEditorZoom } from "../editor/useEditorZoom";
import { HistoryPanel } from "../history/HistoryPanel";
import type { HistoryStore } from "../history/historyStore";
import { usePasteHistory } from "../history/usePasteHistory";
import { themeMenuItem, useColorTheme } from "../theme/useColorTheme";
import { useCompactView } from "../ui/compactView";
import { Icon } from "../ui/icons";
import { OverflowMenu, type MenuEntry } from "../ui/OverflowMenu";
import { ShortcutsSheet, shortcut } from "../ui/ShortcutsSheet";
import { useShortcutsKey } from "../ui/useShortcutsKey";
import { Wordmark } from "../ui/Wordmark";
import { LayoutPicker } from "./LayoutPicker";
import type { WorkspaceLaunch } from "./launch";
import { PaneGrid } from "./PaneGrid";
import { readLayoutMemory, writeLayoutMemory } from "./paneLayout";
import {
  MAX_PANES, addPane, closePane, createWorkspaceState, movePane, openInPane,
  replacePaneDocument, resetPaneDivider, resizePaneLayout, selectPaneLayout,
} from "./paneState";

export interface WorkspaceAppProps {
  initialLaunch?: WorkspaceLaunch;
  historyStore?: HistoryStore;
}

const MENU_LABEL = "More workspace actions";

export function WorkspaceApp({
  initialLaunch = { mode: "panes", source: "" },
  historyStore,
}: WorkspaceAppProps) {
  const [workspace, setWorkspace] = useState(() =>
    createWorkspaceState(
      initialLaunch.mode === "panes" ? initialLaunch.source : "",
      readLayoutMemory(),
    ));
  const [comparison, setComparison] = useState(() =>
    createComparisonState(initialLaunch.mode === "comparison" ? initialLaunch.responseA : ""));
  const [mode, setMode] = useState<"panes" | "comparison">(initialLaunch.mode);
  const { zoom, updateZoom, handleZoomCommand } = useEditorZoom();
  const theme = useColorTheme();
  const { compact, toggle: toggleCompact } = useCompactView();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const history = usePasteHistory(historyStore);
  // The pane that last held focus: a saved paste opens there when it is empty.
  const focusedPane = useRef<string | undefined>(undefined);
  useShortcutsKey(() => setShortcutsOpen(true));

  useEffect(() => writeLayoutMemory(workspace.layoutMemory), [workspace.layoutMemory]);

  const closeHistory = () => {
    setHistoryOpen(false);
    document.querySelector<HTMLElement>(`[aria-label="${MENU_LABEL}"]`)?.focus();
  };

  const menu: MenuEntry[] = [
    { label: "Compact view", icon: "minimal", shortcut: shortcut("Alt Shift Z"), checked: compact, onSelect: toggleCompact },
    { label: "Zoom in", icon: "plus", shortcut: shortcut("Mod +"), onSelect: () => updateZoom(stepEditorZoom(zoom, 1)) },
    { label: "Zoom out", icon: "minus", shortcut: shortcut("Mod −"), onSelect: () => updateZoom(stepEditorZoom(zoom, -1)) },
    { label: `Reset zoom (${zoom}%)`, icon: "reset", shortcut: shortcut("Mod 0"), onSelect: () => updateZoom(DEFAULT_EDITOR_ZOOM) },
    ...(history.enabled ? ["divider" as const, {
      label: "Paste history",
      icon: "history" as const,
      onSelect: () => {
        history.refresh();
        setHistoryOpen(true);
      },
    }] : []),
    "divider",
    themeMenuItem(theme),
    { label: "Keyboard shortcuts", icon: "keyboard", shortcut: "?", onSelect: () => setShortcutsOpen(true) },
  ];

  const comparing = mode === "comparison";

  return <div className="zen-frame" data-compact={compact || undefined}><main
    className="workspace-shell zen-canvas"
    data-compact={compact || undefined}
    onFocus={(event: FocusEvent<HTMLElement>) => {
      const pane = (event.target as HTMLElement).closest<HTMLElement>("[data-pane-id]");
      if (pane) focusedPane.current = pane.dataset.paneId;
    }}
  >
    {compact ? <div className="compact-reveal" aria-hidden="true" /> : null}
    <header className="toolbar workspace-header" data-mode={mode}>
      {comparing ? (
        <div className="wordmark">
          <Wordmark />
          <nav className="mode-crumbs" aria-label="Workspace mode">
            <button className="mode-crumbs__back" type="button" title="Back to the panes" onClick={() => setMode("panes")}>
              Panes
            </button>
            <Icon name="chevronRight" className="icon mode-crumbs__sep" />
            <span className="mode-crumbs__current" aria-current="page"><Icon name="compare" />Compare</span>
          </nav>
        </div>
      ) : <Wordmark subtitle="Temporary workspace · local only" />}
      <span className="toolbar__spacer" />
      {comparing ? null : <>
        <LayoutPicker
          paneCount={workspace.panes.length}
          selected={workspace.layout.preset}
          onSelect={(preset) => setWorkspace((current) => selectPaneLayout(current, preset))}
        />
        <button className="button" type="button" onClick={() => setMode("comparison")}>
          <Icon name="compare" /><span className="button__label">Compare</span>
        </button>
        <button className="button button--primary" type="button"
          disabled={workspace.panes.length >= MAX_PANES}
          title={workspace.panes.length >= MAX_PANES ? `Up to ${MAX_PANES} panes` : undefined}
          onClick={() => setWorkspace((current) => addPane(current))}><Icon name="plus" /><span className="button__label">Add pane</span></button>
        <span className="toolbar__divider" aria-hidden="true" />
      </>}
      <OverflowMenu label={MENU_LABEL} items={menu} />
    </header>
    {comparing ? (
      <ComparisonWorkspace
        state={comparison}
        onChange={setComparison}
        panes={workspace.panes}
        zoom={zoom}
        compact={compact}
        onZoomCommand={handleZoomCommand}
        onBack={() => setMode("panes")}
      />
    ) : (
      <PaneGrid
        halfGap={compact ? 0 : undefined}
        layout={workspace.layout}
        paneIds={workspace.panes.map((pane) => pane.id)}
        onResize={(divider, position) =>
          setWorkspace((current) => resizePaneLayout(current, divider, position))}
        onResetDivider={(divider) => setWorkspace((current) => resetPaneDivider(current, divider))}
        onMove={(fromId, toId) => setWorkspace((current) => movePane(current, fromId, toId))}
        renderPane={(id, drag) => {
          const pane = workspace.panes.find((candidate) => candidate.id === id)!;
          return <JsonPane
            document={pane.document}
            id={pane.id}
            fontScale={zoom}
            compact={compact}
            onChange={(document) => setWorkspace((current) =>
              replacePaneDocument(current, pane.id, document))}
            onClose={() => setWorkspace((current) => closePane(current, pane.id))}
            onZoomCommand={handleZoomCommand}
            onShowShortcuts={() => setShortcutsOpen(true)}
            onDragStart={drag?.onDragStart}
            onDragEnd={drag?.onDragEnd}
          />;
        }}
      />
    )}
    {historyOpen ? (
      <div className="workspace-history">
        <HistoryPanel
          remember={history.remember}
          entries={history.entries}
          unavailable={history.unavailable}
          now={Date.now()}
          onRememberChange={(remember) => history.setRemember(remember, "")}
          onSelect={(id) => {
            const text = history.select(id);
            if (text !== undefined) {
              setMode("panes");
              setWorkspace((current) => openInPane(current, text, focusedPane.current));
            }
            closeHistory();
          }}
          onRemove={history.remove}
          onClearAll={history.clearAll}
          onClose={closeHistory}
        />
      </div>
    ) : null}
    {shortcutsOpen ? <ShortcutsSheet onClose={() => setShortcutsOpen(false)} /> : null}
  </main></div>;
}
