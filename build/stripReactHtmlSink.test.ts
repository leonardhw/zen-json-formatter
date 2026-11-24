import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { stripReactHtmlSink } from "./stripReactHtmlSink";

// The cjs files are not in react-dom's "exports", so resolve them from its package.json.
const reactDomClient = join(
  dirname(createRequire(import.meta.url).resolve("react-dom/package.json")),
  "cjs/react-dom-client.production.js",
);

describe("stripReactHtmlSink", () => {
  it("replaces both dangerouslySetInnerHTML assignments in the installed React DOM", () => {
    const source = readFileSync(reactDomClient, "utf8");
    const result = stripReactHtmlSink(source);

    expect(result).not.toContain("domElement.innerHTML = key");
    expect(result.match(/dangerouslySetInnerHTML is disabled/g)).toHaveLength(2);
    // The constant `<script>` parse trick is not a dynamic sink and stays.
    expect(result).toContain('innerHTML = "<script>\\x3c/script>"');
  });

  it("fails loudly when React's code no longer has the expected shape", () => {
    expect(() => stripReactHtmlSink("domElement.innerHTML = key;")).toThrow(/expected 2/);
    expect(() => stripReactHtmlSink("nothing here")).toThrow(/expected 2/);
  });
});
