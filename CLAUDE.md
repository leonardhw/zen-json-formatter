# CLAUDE.md

Architecture, commands and development conventions for contributors and coding agents (Claude Code reads this file automatically). Machine-local notes can go in `CLAUDE.local.md`, which is gitignored.

## What this is

A **local-only JSON formatter** delivered as a Manifest V3 extension for Firefox / Zen Browser (min 140) and Chrome (min 114, for lossless `JSON.rawJSON` numbers). React 19 + TypeScript, built with Vite, tested with Vitest. Pasted JSON never leaves the device. Treat that privacy guarantee as a hard constraint when changing anything: no network egress, no permissions (both manifests currently request none). JSON is kept only in memory, except for the popup's opt-in **Remember pastes** history: the last 10 entries in IndexedDB, deleted when the user unticks it or clears it (`src/history/historyState.ts`, `src/history/historyStore.ts`). Don't persist JSON anywhere else.

## Commands

```sh
npm ci
npm test                 # vitest run — full suite (jsdom)
npm run test:watch       # vitest watch
npx vitest run src/json/formatJson.test.ts   # single test file
npx vitest run -t "least-privilege"          # single test by name
npm run typecheck        # tsc -b (project references)
npm run build            # tsc -b && vite build -> dist/ (unpacked Firefox/Zen extension)
npm run build:chrome     # tsc -b && vite build --mode chrome -> dist-chrome/ (unpacked Chrome extension)
npm run package          # build + web-ext build -> web-ext-artifacts/*.zip
npm run package:chrome   # build:chrome + zip for the Chrome Web Store
npm run package:source   # git archive HEAD -> source zip for addons.mozilla.org review
npm run sign:unlisted    # build + web-ext sign (needs WEB_EXT_API_KEY / WEB_EXT_API_SECRET)
npx web-ext@8 lint --source-dir dist         # lint the built extension
```

Load in Firefox/Zen: `npm run build`, then `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → pick `dist/manifest.json`. Load in Chrome: `npm run build:chrome`, then `chrome://extensions` → Developer mode → **Load unpacked** → pick `dist-chrome/`. Rebuild + reload after every change.

Releases follow the checklist in the README. Change the version deliberately, keeping `package.json`, the `package-lock.json` root entries and both manifests in sync.

## Architecture

Three runtime surfaces, wired by Vite's multi-entry build (`vite.config.ts`):

- **Popup** — `index.html` → `src/main.tsx` → `src/popup/PopupApp.tsx`. Paste/format one document.
- **Workspace** — `workspace.html` → `src/workspace/main.tsx` → `src/workspace/WorkspaceApp.tsx`. Up to `MAX_PANES` (4) manually-added panes.
- **Background** — `src/background/background.ts`, emitted to `assets/background.js` (a fixed name the manifests reference; the popup/workspace bundles get hashed names). A Firefox background script / Chrome service worker whose only job is the popup → workspace handoff.

The build target is chosen by Vite mode: the default writes `dist/` with `manifests/firefox.json`, `--mode chrome` writes `dist-chrome/` with `manifests/chrome.json` (emitted as `manifest.json` by the `extensionManifest` plugin in `vite.config.ts`). Their shape (no permissions, versions matching `package.json`, Gecko settings vs. service worker) is asserted by `src/manifest.test.ts` — update that test whenever a manifest changes, and bump the version in `package.json` and both manifests together.

### Pure state modules vs. React shells

The core logic is deliberately kept as **pure, framework-free reducer functions** that React components call. This is the main pattern to follow — put behavior in these modules (with unit tests) and keep components thin:

- `src/json/formatJson.ts` — parse + 2-space stringify, returns a tagged `empty | valid | invalid` result.
- `src/json/documentState.ts` — `JsonDocumentState` transitions (`createJsonDocument`, `editJsonDocument`, `setJsonDocumentView`, `prettifyJsonDocument`).
- `src/json/describeJsonError.ts` — turns parser errors into human-readable messages.
- `src/workspace/paneState.ts` — multi-pane `WorkspaceState` transitions.
- `src/workspace/paneLayout.ts` — pane layout presets, slot rectangles and divider resizing (rendered by `PaneGrid.tsx`).
- `src/history/historyState.ts` — popup paste history transitions (last 10, newest first); persisted by `historyStore.ts` (IndexedDB) only while **Remember pastes** is on.
- `src/comparison/comparisonState.ts` / `jsonDiff.ts` — JSON compare state and diffing.
- `src/json/losslessJson.ts` — lossless number parsing (`JSON.rawJSON`); every parse goes through it so big integers and literals like `1.0` survive.
- `src/search/findMatches.ts` / `findState.ts` — find (case, regex, key/value scope) and the find widget's state; `src/json/filterJson.ts` builds the "only matching" view; `src/json/jsonPath.ts` maps offsets to JSON paths.

Almost every file has a colocated `*.test.ts(x)`. Add tests there.

### Popup → workspace handoff

`src/workspace/workspaceTransfer.ts` holds the client side. The popup sends `create-workspace` with the `WorkspaceLaunch`; the background stores it in memory behind a one-time `crypto.randomUUID()` token (expires after 30 s), opens `workspace.html?transfer=<token>`, and the workspace sends `claim-workspace` to receive the launch. The JSON never appears in the URL.

### Cross-browser API access

Get the WebExtension API from `extensionApi()` (`src/extension/extensionApi.ts`), never the bare `browser` / `chrome` globals: it returns Firefox's `browser` or Chrome's `chrome` (both promise-based in MV3, typed by `@types/firefox-webext-browser`) and `undefined` outside an extension page, which keeps components testable in jsdom. Stick to APIs both browsers implement. In `runtime.onMessage` listeners reply with `sendResponse` — Chrome ignores a returned promise.

Never use `dangerouslySetInnerHTML` or `innerHTML`. The build (`build/stripReactHtmlSink.ts`) replaces React DOM's HTML sink with a throw so addons.mozilla.org validation stays warning-free; it fails the build if a React upgrade changes that code.

### Testing notes

- Vitest runs in `jsdom` with `@testing-library/react`; setup in `src/test/setup.ts`. `.worktrees/**` is excluded from the suite (see `vite.config.ts`).
- Components accept injectable seams (e.g. `PopupApp`'s `openWorkspace` prop, `WorkspaceApp`'s `initialLaunch`) so tests run without a real background. Stub `browser` or `chrome` with `vi.stubGlobal` to test extension code.

## Working guidelines

Adapted from [Karpathy's notes on LLM coding pitfalls](https://x.com/karpathy/status/2015883857489522876). Bias toward caution over speed; use judgment on trivial tasks.

1. **Think before coding.** State assumptions explicitly and ask when uncertain. If multiple interpretations exist, surface them instead of silently picking one. If a simpler approach exists, say so.
2. **Simplicity first.** Write the minimum code that solves the problem — nothing speculative. No unrequested abstractions, configurability, or error handling for impossible cases. This matches the existing "pure reducer + thin shell" style; if 200 lines could be 50, rewrite it.
3. **Surgical changes.** Touch only what the request requires. Don't refactor, reformat, or "improve" adjacent code, and match existing style. Remove only the imports/vars your own changes orphan; mention pre-existing dead code rather than deleting it. Every changed line should trace to the request.
4. **Goal-driven execution.** Turn tasks into verifiable goals and loop until they pass — reproduce a bug with a failing test before fixing, keep the suite green before and after a refactor. For multi-step work, state a brief plan with a verify check per step.
