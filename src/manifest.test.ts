import { describe, expect, it } from "vitest";
import chrome from "../manifests/chrome.json";
import firefox from "../manifests/firefox.json";
import pkg from "../package.json";

const ICON_SIZES = [16, 32, 48, 128];
const icons = Object.fromEntries(ICON_SIZES.map((size) => [String(size), `icons/icon-${size}.png`]));
const iconFiles = import.meta.glob<string>("../public/icons/*.png", { eager: true, query: "?inline", import: "default" });

/** Width and height from a PNG's IHDR chunk. */
function pngSize(dataUrl: string): [number, number] {
  const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (char) => char.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  return [view.getUint32(16), view.getUint32(20)];
}

describe("extension manifests", () => {
  it.each([
    ["firefox", firefox],
    ["chrome", chrome],
  ])("keeps the %s manifest permission-free and in step with package.json", (_, manifest) => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.version).toBe(pkg.version);
    expect(manifest.action.default_popup).toBe("index.html");
    expect(manifest).not.toHaveProperty("permissions");
    expect(manifest).not.toHaveProperty("optional_permissions");
    expect(manifest).not.toHaveProperty("host_permissions");
    expect(manifest).not.toHaveProperty("optional_host_permissions");
    expect(manifest).not.toHaveProperty("content_scripts");
  });

  it.each([
    ["firefox", firefox],
    ["chrome", chrome],
  ])("gives the %s toolbar button and add-on listing the { } logo at 16–128 px", (_, manifest) => {
    expect(manifest.icons).toEqual(icons);
    expect(manifest.action.default_icon).toEqual(icons);
  });

  it("ships every icon as a square PNG of its declared size", () => {
    for (const size of ICON_SIZES) {
      const file = iconFiles[`../public/icons/icon-${size}.png`];
      expect(file, `public/icons/icon-${size}.png`).toBeDefined();
      expect(pngSize(file)).toEqual([size, size]);
    }
  });

  it("defines the Firefox/Zen background script and Gecko settings", () => {
    expect(firefox.background).toEqual({
      scripts: ["assets/background.js"],
      type: "module",
    });
    expect(firefox.browser_specific_settings.gecko.id).toBe("zen-json-formatter@onad.dev");
    expect(firefox.browser_specific_settings.gecko.strict_min_version).toBe("140.0");
    expect(firefox.browser_specific_settings.gecko.data_collection_permissions).toEqual({
      required: ["none"],
    });
    // Firefox for Android only supports data_collection_permissions from 142.
    expect(firefox.browser_specific_settings.gecko_android).toEqual({ strict_min_version: "142.0" });
  });

  it("defines the Chrome service worker without Firefox-only keys", () => {
    expect(chrome.background).toEqual({
      service_worker: "assets/background.js",
      type: "module",
    });
    expect(chrome.minimum_chrome_version).toBe("114");
    expect(chrome).not.toHaveProperty("browser_specific_settings");
  });
});
