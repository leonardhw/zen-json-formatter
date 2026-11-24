import { afterEach, describe, expect, it, vi } from "vitest";
import { claimWorkspaceLaunch, openWorkspace } from "./workspaceTransfer";

describe("workspace transfer client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks the background to open a workspace with the launch", async () => {
    const sendMessage = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("chrome", { runtime: { sendMessage } });

    await openWorkspace({ mode: "panes", source: "{}" });

    expect(sendMessage).toHaveBeenCalledWith({
      type: "create-workspace",
      launch: { mode: "panes", source: "{}" },
    });
  });

  it("claims the launch behind a transfer token", async () => {
    const launch = { mode: "panes", source: "{}" };
    const sendMessage = vi.fn().mockResolvedValue(launch);
    vi.stubGlobal("browser", { runtime: { sendMessage } });

    await expect(claimWorkspaceLaunch("token")).resolves.toEqual(launch);
    expect(sendMessage).toHaveBeenCalledWith({ type: "claim-workspace", transferToken: "token" });
  });

  it("starts empty without a token, an extension, or a reachable background", async () => {
    await expect(claimWorkspaceLaunch("token")).resolves.toBeUndefined();

    const sendMessage = vi.fn().mockRejectedValue(new Error("no receiver"));
    vi.stubGlobal("browser", { runtime: { sendMessage } });
    await expect(claimWorkspaceLaunch("")).resolves.toBeUndefined();
    await expect(claimWorkspaceLaunch("token")).resolves.toBeUndefined();
  });
});
