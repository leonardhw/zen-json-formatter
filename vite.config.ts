import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { configDefaults, defineConfig } from "vitest/config";
import { reactHtmlSinkPlugin } from "./build/stripReactHtmlSink";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

type BrowserTarget = "firefox" | "chrome";

function extensionManifest(target: BrowserTarget): Plugin {
  return {
    name: "extension-manifest",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "manifest.json",
        source: readFileSync(resolve(rootDir, `manifests/${target}.json`), "utf8"),
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const target: BrowserTarget = mode === "chrome" ? "chrome" : "firefox";

  return {
    base: "./",
    plugins: [react(), reactHtmlSinkPlugin(), extensionManifest(target)],
    build: {
      chunkSizeWarningLimit: 700,
      emptyOutDir: true,
      outDir: target === "chrome" ? "dist-chrome" : "dist",
      rollupOptions: {
        input: {
          popup: resolve(rootDir, "index.html"),
          workspace: resolve(rootDir, "workspace.html"),
          background: resolve(rootDir, "src/background/background.ts"),
        },
        output: {
          entryFileNames: (chunk) =>
            chunk.name === "background"
              ? "assets/background.js"
              : "assets/[name]-[hash].js",
        },
      },
    },
    test: {
      environment: "jsdom",
      exclude: [...configDefaults.exclude, ".worktrees/**"],
      globals: true,
      setupFiles: "./src/test/setup.ts",
    },
  };
});
