type ExtensionScope = { browser?: typeof browser; chrome?: typeof browser };

// Firefox exposes the WebExtension API as `browser`; Chrome only as `chrome`.
// Both are promise-based in Manifest V3, so the Firefox typings cover the calls we make.
export function extensionApi(): typeof browser | undefined {
  const scope = globalThis as ExtensionScope;
  if (scope.browser?.runtime?.sendMessage) {
    return scope.browser;
  }
  return scope.chrome?.runtime?.sendMessage ? scope.chrome : undefined;
}
