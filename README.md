# Zen JSON Formatter

A calm, private JSON formatter for **Firefox, Zen Browser and Chrome**. Paste JSON, read it, find anything in it, fold what you don't need, and compare two documents side by side. Everything runs on your device.

- **No permissions.** It can't see your tabs, pages or history.
- **No network.** No analytics, tracking, ads or remote code.
- **Your JSON stays in memory.** The optional paste history (last 10, on your device) is off until you turn it on.
- **Open source**, MIT licensed.

![Popup with find open](assets/screenshots/popup-find.png)

## Features

**Read**
- Formatted, minified and original views with syntax highlighting.
- Unwraps stringified and escaped JSON automatically (`"{\"a\":1}"` becomes an object).
- Exact numbers: 64-bit IDs such as `12345678901234567890` and literals like `1.0` are kept exactly as written.
- Invalid JSON keeps your text, marks the broken line and token, and explains the error with line and column.

**Find**
- One search box (`⌘/Ctrl F` or `/`): every match highlighted, the current one emphasised, `n / N` counter, `Enter` / `⇧ Enter` to step, matches marked on the scrollbar.
- Match case, regular expressions, and search in keys, values or both.
- **Only matching** shows just the matching records with their original array indices, or only the matched fields.
- The JSON path of the cursor or match (`$.users[2].address.city`) is shown and copied with one click.

**Navigate**
- VS Code-style folding: fold all, unfold all, fold to any level, `{… 4 keys}` summaries; folds survive view switches.
- Path breadcrumb, status bar, and keyboard shortcuts for everything (press `?`).

**Work with several documents**
- A workspace tab with up to four resizable panes in several layouts.
- **Compare** two documents: differences listed by type (value, type, missing) and highlighted on both sides, synchronised scrolling, resizable split.

![Compare view](assets/screenshots/compare.png)

Light and dark themes.

## Install

- **Firefox / Zen Browser:** addons.mozilla.org (listing coming soon)
- **Chrome and Chromium browsers:** Chrome Web Store (listing coming soon)

Requires Firefox/Zen 140+ or Chrome 114+.

## Privacy

See [PRIVACY.md](PRIVACY.md). In short: nothing is collected or transmitted. Settings (theme, zoom, layout sizes) are stored locally; JSON is only stored if you turn on **Remember pastes**, and turning it off deletes the history.

## Develop

Requirements: Node.js 24 and npm 11.

```sh
npm ci
npm test               # Vitest (jsdom)
npm run typecheck
npm run dev            # Vite dev server: /index.html (popup) and /workspace.html
npm run build          # Firefox/Zen extension in dist/
npm run build:chrome   # Chrome extension in dist-chrome/
npx web-ext@8 lint --source-dir dist
```

Load the development build:

- **Firefox / Zen:** `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → `dist/manifest.json`.
- **Chrome:** `chrome://extensions` → **Developer mode** → **Load unpacked** → `dist-chrome/`.

Architecture notes, conventions and testing guidance are in [CLAUDE.md](CLAUDE.md).

## Package and release

```sh
npm run package          # web-ext-artifacts/zen-json-formatter-<version>.zip (Firefox/Zen)
npm run package:chrome   # web-ext-artifacts/zen-json-formatter-chrome-<version>.zip
npm run package:source   # web-ext-artifacts/zen-json-formatter-source.zip (for AMO review)
```

`package:source` archives the committed `HEAD`, not uncommitted changes.

Release checklist:

1. Set the same version in `package.json`, the `package-lock.json` root entries and both manifests (`src/manifest.test.ts` checks they match).
2. Run `npm test`, `npm run typecheck` and the three package commands.
3. Commit, tag `v<version>`, and create the source archive from that same commit.
4. Submit the Firefox zip with its matching source archive to addons.mozilla.org, and the Chrome zip to the Chrome Web Store. [PRIVACY.md](PRIVACY.md) is the privacy policy for both.

### Reproducible build for Firefox review

The bundle is minified by Vite, so addons.mozilla.org reviewers rebuild it from source. On macOS, Linux or Windows with Node.js 24 and npm 11:

```sh
npm ci
npm run build
```

The files in `dist/` match the submitted Firefox package.

## Security

Please report vulnerabilities privately through [GitHub security advisories](https://github.com/leonardhw/zen-json-formatter/security/advisories/new) rather than public issues.

## License

[MIT](LICENSE)
