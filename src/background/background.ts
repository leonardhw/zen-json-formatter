import { extensionApi } from "../extension/extensionApi";
import type { WorkspaceLaunch } from "../workspace/launch";
import type { WorkspaceTransferMessage } from "../workspace/workspaceTransfer";

const api = extensionApi()!;
const transfers = new Map<string, WorkspaceLaunch>();

// Respond with sendResponse rather than a returned promise: Chrome ignores returned promises.
api.runtime.onMessage.addListener((incoming: unknown, _sender, sendResponse) => {
  const message = incoming as Partial<WorkspaceTransferMessage>;

  if (message.type === "create-workspace" && message.launch) {
    const token = crypto.randomUUID();
    transfers.set(token, message.launch);
    setTimeout(() => transfers.delete(token), 30_000);
    void api.tabs.create({
      url: api.runtime.getURL(`workspace.html?transfer=${encodeURIComponent(token)}`),
    });
    sendResponse();
    return;
  }

  if (message.type === "claim-workspace" && message.transferToken) {
    const launch = transfers.get(message.transferToken);
    transfers.delete(message.transferToken);
    sendResponse(launch);
  }
});
