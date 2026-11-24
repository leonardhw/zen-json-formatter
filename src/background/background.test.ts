import { afterEach, describe, expect, it, vi } from "vitest";

type Listener = (
  message: unknown,
  sender: unknown,
  sendResponse: (response?: unknown) => void,
) => void;

async function loadBackground(namespace: "browser" | "chrome") {
  vi.resetModules();
  let listener: Listener = () => undefined;
  const create = vi.fn().mockResolvedValue(undefined);

  vi.stubGlobal("crypto", { randomUUID: () => "opaque-token" });
  vi.stubGlobal(namespace, {
    runtime: {
      getURL: (value: string) => `extension://test/${value}`,
      onMessage: { addListener: (next: Listener) => { listener = next; } },
      sendMessage: vi.fn(),
    },
    tabs: { create },
  });
  await import("./background");

  const send = (message: unknown) => {
    const sendResponse = vi.fn();
    listener(message, {}, sendResponse);
    return sendResponse;
  };
  return { create, send };
}

describe("background workspace transfer", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(["browser", "chrome"] as const)(
    "hands a launch to the workspace once behind an opaque token (%s)",
    async (namespace) => {
      const { create, send } = await loadBackground(namespace);
      const launch = { mode: "comparison", responseA: '{"secret":true}' };

      expect(send({ type: "create-workspace", launch })).toHaveBeenCalledWith();
      expect(create).toHaveBeenCalledWith({
        url: "extension://test/workspace.html?transfer=opaque-token",
      });
      expect(create.mock.calls[0][0].url).not.toContain("secret");

      expect(send({ type: "claim-workspace", transferToken: "opaque-token" }))
        .toHaveBeenCalledWith(launch);
      expect(send({ type: "claim-workspace", transferToken: "opaque-token" }))
        .toHaveBeenCalledWith(undefined);
    },
  );

  it("expires unclaimed transfers", async () => {
    vi.useFakeTimers();
    try {
      const { send } = await loadBackground("browser");
      send({ type: "create-workspace", launch: { mode: "panes", source: "{}" } });

      vi.advanceTimersByTime(30_000);

      expect(send({ type: "claim-workspace", transferToken: "opaque-token" }))
        .toHaveBeenCalledWith(undefined);
    } finally {
      vi.useRealTimers();
    }
  });
});
