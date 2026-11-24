import {
  createJsonDocument,
  editJsonDocument,
  type JsonDocumentState,
} from "../json/documentState";
import {
  EMPTY_LAYOUT_MEMORY,
  arrangePanes,
  moveDivider,
  presetsFor,
  recallArrangement,
  recallPreset,
  rememberArrangement,
  resetDivider,
  type LayoutMemory,
  type LayoutPresetId,
  type PaneArrangement,
  type PaneDivider,
} from "./paneLayout";

export const MAX_PANES = 4;

export interface WorkspacePane {
  id: string;
  document: JsonDocumentState;
}

export interface WorkspaceState {
  panes: WorkspacePane[];
  nextPaneNumber: number;
  layout: PaneArrangement;
  layoutMemory: LayoutMemory;
}

export function createWorkspaceState(
  source = "",
  layoutMemory: LayoutMemory = EMPTY_LAYOUT_MEMORY,
): WorkspaceState {
  return {
    panes: [{ id: "pane-1", document: createJsonDocument(source) }],
    nextPaneNumber: 2,
    layout: recallArrangement(layoutMemory, 1),
    layoutMemory,
  };
}

function withLayout(state: WorkspaceState, layout: PaneArrangement): WorkspaceState {
  return { ...state, layout, layoutMemory: rememberArrangement(state.layoutMemory, layout) };
}

export function addPane(state: WorkspaceState, source = ""): WorkspaceState {
  if (state.panes.length >= MAX_PANES) {
    return state;
  }

  const panes = [
    ...state.panes,
    {
      id: `pane-${state.nextPaneNumber}`,
      document: createJsonDocument(source),
    },
  ];
  return {
    ...state,
    panes,
    nextPaneNumber: state.nextPaneNumber + 1,
    layout: recallArrangement(state.layoutMemory, panes.length),
  };
}

export function updatePane(
  state: WorkspaceState,
  paneId: string,
  original: string,
): WorkspaceState {
  return {
    ...state,
    panes: state.panes.map((pane) =>
      pane.id === paneId
        ? { ...pane, document: editJsonDocument(pane.document, original) }
        : pane,
    ),
  };
}

export function replacePaneDocument(
  state: WorkspaceState,
  paneId: string,
  document: JsonDocumentState,
): WorkspaceState {
  return {
    ...state,
    panes: state.panes.map((pane) =>
      pane.id === paneId ? { ...pane, document } : pane,
    ),
  };
}

const isEmpty = (pane: WorkspacePane) => pane.document.original.trim() === "";

/**
 * Opens `source` (e.g. a saved paste): in the focused pane when it is empty, else in another
 * empty pane, else in a new pane, else in the focused (or last) pane.
 */
export function openInPane(state: WorkspaceState, source: string, focusedId?: string): WorkspaceState {
  const focused = state.panes.find((pane) => pane.id === focusedId);
  const target = focused && isEmpty(focused) ? focused : state.panes.find(isEmpty);
  if (!target && state.panes.length < MAX_PANES) return addPane(state, source);
  const id = (target ?? focused ?? state.panes.at(-1)!).id;
  return replacePaneDocument(state, id, createJsonDocument(source));
}

export function closePane(state: WorkspaceState, paneId: string): WorkspaceState {
  if (state.panes.length === 1) {
    return {
      ...state,
      panes: [{ ...state.panes[0], document: createJsonDocument() }],
    };
  }

  const panes = state.panes.filter((pane) => pane.id !== paneId);
  return { ...state, panes, layout: recallArrangement(state.layoutMemory, panes.length) };
}

/** Switches to a layout with its remembered sizes; picking the current layout resets its sizes. */
export function selectPaneLayout(state: WorkspaceState, preset: LayoutPresetId): WorkspaceState {
  if (!presetsFor(state.panes.length).some((candidate) => candidate.preset === preset)) {
    return state;
  }
  return withLayout(state, preset === state.layout.preset
    ? arrangePanes(preset)
    : recallPreset(state.layoutMemory, preset));
}

export function resizePaneLayout(
  state: WorkspaceState,
  divider: PaneDivider,
  position: number,
): WorkspaceState {
  return withLayout(state, moveDivider(state.layout, divider, position));
}

/** Double-click on a divider: back to the layout's default position. */
export function resetPaneDivider(state: WorkspaceState, divider: PaneDivider): WorkspaceState {
  return withLayout(state, resetDivider(state.layout, divider));
}

/** Swaps two panes' places in the layout. */
export function movePane(state: WorkspaceState, fromId: string, toId: string): WorkspaceState {
  const from = state.panes.findIndex((pane) => pane.id === fromId);
  const to = state.panes.findIndex((pane) => pane.id === toId);
  if (from === -1 || to === -1 || from === to) {
    return state;
  }
  const panes = [...state.panes];
  [panes[from], panes[to]] = [panes[to], panes[from]];
  return { ...state, panes };
}
