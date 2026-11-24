import { getJsonDocumentText } from "../json/documentState";
import type { WorkspacePane } from "../workspace/paneState";
import type { ComparisonSide } from "./types";
export function PaneLoader({ side, panes, onLoad }: { side: ComparisonSide; panes: WorkspacePane[]; onLoad: (text: string, label: string) => void }) {
  const loadable = panes.filter((pane) => getJsonDocumentText(pane.document).trim() !== "");
  if (loadable.length === 0) return null;
  return <label className="comparison-loader"><span className="visually-hidden">Load from pane</span>
    <select aria-label={`Load Response ${side.toUpperCase()} from pane`} defaultValue="" onChange={(event) => {
      const pane = loadable.find((item) => item.id === event.currentTarget.value);
      if (pane) onLoad(getJsonDocumentText(pane.document), pane.id.replace("pane-", "Pane "));
      event.currentTarget.value = "";
    }}><option value="" disabled>Load from pane…</option>{loadable.map((pane) =>
      <option key={pane.id} value={pane.id}>{pane.id.replace("pane-", "Pane ")}</option>)}</select>
  </label>;
}
