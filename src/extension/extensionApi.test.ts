import { afterEach, describe, expect, it, vi } from "vitest";
import { extensionApi } from "./extensionApi";

function api() {
  return { runtime: { sendMessage: vi.fn() } };
}

describe("extensionApi", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses the Firefox browser namespace when present", () => {
    const firefox = api();
    vi.stubGlobal("browser", firefox);
    vi.stubGlobal("chrome", api());

    expect(extensionApi()).toBe(firefox);
  });

  it("falls back to the Chrome namespace", () => {
    const chrome = api();
    vi.stubGlobal("chrome", chrome);

    expect(extensionApi()).toBe(chrome);
  });

  it("is unavailable outside an extension page", () => {
    vi.stubGlobal("chrome", {});

    expect(extensionApi()).toBeUndefined();
  });
});
