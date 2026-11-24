import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createIndexedDbHistoryStore } from "./history/historyStore";
import { PopupApp } from "./popup/PopupApp";
import { applyStoredColorTheme } from "./theme/useColorTheme";
import { openWorkspace } from "./workspace/workspaceTransfer";
import "./styles/theme.css";
import "./popup/popup.css";

applyStoredColorTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PopupApp openWorkspace={openWorkspace} historyStore={createIndexedDbHistoryStore()} />
  </StrictMode>,
);
