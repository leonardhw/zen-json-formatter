import type { Plugin } from "vite";

// React DOM's only dynamic HTML sink: the `dangerouslySetInnerHTML` handler (once for initial
// props, once for updates). This extension never uses that prop, so the build swaps the
// assignment for a throw. That removes the sink (and AMO's UNSAFE_VAR_ASSIGNMENT warnings).
const SINK = "domElement.innerHTML = key;";
const EXPECTED = 2;
const REPLACEMENT = 'throw Error("dangerouslySetInnerHTML is disabled in this build");';

export function stripReactHtmlSink(code: string): string {
  const found = code.split(SINK).length - 1;
  if (found !== EXPECTED) {
    throw new Error(
      `stripReactHtmlSink: found ${found} \`${SINK}\` in react-dom, expected ${EXPECTED}. ` +
        "React changed; update build/stripReactHtmlSink.ts.",
    );
  }
  return code.split(SINK).join(REPLACEMENT);
}

export function reactHtmlSinkPlugin(): Plugin {
  return {
    name: "strip-react-html-sink",
    apply: "build",
    transform(code, id) {
      if (!/react-dom[\\/]cjs[\\/]react-dom-client\.production\.js$/.test(id)) return null;
      return { code: stripReactHtmlSink(code), map: null };
    },
  };
}
