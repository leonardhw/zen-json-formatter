import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createIndexedDbHistoryStore } from "../history/historyStore";
import { applyStoredColorTheme } from "../theme/useColorTheme";
import { WorkspaceApp } from "./WorkspaceApp";
import { claimWorkspaceLaunch } from "./workspaceTransfer";
import "../styles/theme.css";
import "./workspace.css";

applyStoredColorTheme();

const root = createRoot(document.getElementById("root")!);
root.render(<main className="workspace-loading">Opening JSON workspace...</main>);

// Claim outside React so StrictMode's double effects cannot spend the one-time token twice.
const transferToken = new URLSearchParams(window.location.search).get("transfer") ?? "";
void claimWorkspaceLaunch(transferToken).then((launch) => {
  root.render(
    <StrictMode>
      <WorkspaceApp initialLaunch={launch} historyStore={createIndexedDbHistoryStore()} />
    </StrictMode>,
  );
});
