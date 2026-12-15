import { Fragment, useEffect, useRef } from "react";
import { Icon } from "./icons";

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
/** "Mod K Mod 0" → "⌘K ⌘0" on macOS, "Ctrl+K Ctrl+0" elsewhere (menu hints and tooltips). */
export const shortcut = (keys: string) =>
  keys.replaceAll("Mod ", IS_MAC ? "⌘" : "Ctrl+").replaceAll("Alt ", IS_MAC ? "⌥" : "Alt+");

const MAC_KEYS: Record<string, string> = { Mod: "⌘", Alt: "⌥", Shift: "⇧", Enter: "↵" };
const OTHER_KEYS: Record<string, string> = { Mod: "Ctrl" };

/** One key cap: "Mod Shift Enter" → "⌘⇧↵" on macOS, "Ctrl+Shift+Enter" elsewhere. */
export function keyCap(combo: string): string {
  const parts = combo.split(" ").map((part) => (IS_MAC ? MAC_KEYS : OTHER_KEYS)[part] ?? part);
  return parts.join(IS_MAC ? "" : "+");
}

/** A row's keys: alternatives (shown with "/"), each a sequence of key caps (a chord). */
type Keys = string[][];
type Row = [label: string, keys: Keys];

// Only shortcuts the app handles. Browser-reserved ones (⌘W, ⌘⇧N, ⌘H, ⌘1–9, ⌘⇧P) are left out.
const COLUMNS: [string, Row[]][][] = [
  [
    ["Find", [
      ["Open find", [["Mod F"], ["/"]]],
      ["Next match", [["Enter"], ["↓"]]],
      ["Previous match", [["Shift Enter"], ["↑"]]],
      ["Match case", [["Alt C"]]],
      ["Regex", [["Alt R"]]],
      ["Only matching", [["Alt M"]]],
      ["Hide context fields", [["Alt H"]]],
      ["Replace row", [["Alt E"]]],
      ["Replace all", [["Mod Enter"]]],
      ["Cycle scope", [["Alt S"]]],
      ["Close find", [["Esc"]]],
    ]],
    ["Folding", [
      ["Fold / unfold", [["Mod Alt ["], ["Mod Alt ]"]]],
      ["Fold all", [["Mod K", "Mod 0"]]],
      ["Unfold all", [["Mod K", "Mod J"]]],
      ["Fold level 1–3", [["Mod K", "Mod 1–3"]]],
    ]],
  ],
  [
    ["Editor", [
      ["Zoom in / out", [["Mod +"], ["Mod −"]]],
      ["Reset zoom", [["Mod 0"]]],
      ["Compact view", [["Alt Shift Z"]]],
      ["Undo / redo", [["Mod Z"], ["Mod Shift Z"]]],
      ["Select all", [["Mod A"]]],
    ]],
    ["General", [
      ["Resize panes (divider focused)", [["←"], ["→"]]],
      ["Move through menus", [["↑"], ["↓"]]],
      ["Open a submenu / back", [["→"], ["←"]]],
      ["Close menu or dialog", [["Esc"]]],
      ["This sheet", [["?"]]],
    ]],
  ],
];

/** The `?` overlay (Figma "Keyboard shortcuts overlay"). */
export function ShortcutsSheet({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  return (
    <div className="sheet-backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        onKeyDown={(event) => { if (event.key === "Escape") { event.stopPropagation(); onClose(); } }}
      >
        <header className="sheet__header">
          <Icon name="keyboard" />
          <h2 id="shortcuts-title">Keyboard shortcuts</h2>
          <span className="sheet__note">{IS_MAC ? "Ctrl on Windows / Linux" : "⌘ on macOS"}</span>
          <button ref={closeRef} className="icon-button" type="button" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <div className="sheet__columns">
          {COLUMNS.map((groups, column) => (
            <div key={column} className="sheet__column">
              {groups.map(([title, rows]) => (
                <section key={title} className="sheet__group">
                  <h3>{title}</h3>
                  <dl>
                    {rows.map(([label, alternatives]) => (
                      <div key={label} className="sheet__row">
                        <dt>{label}</dt>
                        <dd>
                          {alternatives.map((chord, index) => (
                            <Fragment key={index}>
                              {index > 0 ? <span className="sheet__or" aria-label="or">/</span> : null}
                              {chord.map((combo) => <kbd key={combo}>{keyCap(combo)}</kbd>)}
                            </Fragment>
                          ))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
