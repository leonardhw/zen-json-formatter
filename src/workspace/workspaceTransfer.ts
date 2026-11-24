import { extensionApi } from "../extension/extensionApi";
import type { WorkspaceLaunch } from "./launch";

export type WorkspaceTransferMessage =
  | { type: "create-workspace"; launch: WorkspaceLaunch }
  | { type: "claim-workspace"; transferToken: string };

export async function openWorkspace(launch: WorkspaceLaunch): Promise<void> {
  const message: WorkspaceTransferMessage = { type: "create-workspace", launch };
  await extensionApi()?.runtime.sendMessage(message);
}

export async function claimWorkspaceLaunch(
  transferToken: string,
): Promise<WorkspaceLaunch | undefined> {
  const api = extensionApi();
  if (!api || !transferToken) {
    return undefined;
  }
  const message: WorkspaceTransferMessage = { type: "claim-workspace", transferToken };
  try {
    return (await api.runtime.sendMessage(message)) ?? undefined;
  } catch {
    return undefined;
  }
}
