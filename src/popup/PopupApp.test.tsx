import {
  forwardRef,
  useImperativeHandle,
  type ClipboardEvent,
  type ChangeEvent,
} from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { JsonEditorHandle, JsonEditorProps } from "../editor/JsonEditor";
import { REMEMBER_PASTES_STORAGE_KEY } from "../history/rememberPastes";
import { memoryHistoryStore } from "../test/memoryHistoryStore";
import { PopupApp, type PopupAppProps } from "./PopupApp";

vi.mock("../editor/JsonEditor", () => ({
  JsonEditor: forwardRef<JsonEditorHandle, JsonEditorProps>(
    ({ value, fontScale, onChange, onPaste, onZoomCommand }, ref) => {
      useImperativeHandle(ref, () => ({
        focus: () => document.querySelector<HTMLTextAreaElement>("[aria-label='JSON editor']")?.focus(),
        foldAll: vi.fn(),
        unfoldAll: vi.fn(),
        foldToLevel: vi.fn(),
        replace: vi.fn(),
        view: () => null,
      }));

      const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
        event.preventDefault();
        const pasted = event.clipboardData.getData("text/plain");
        const start = event.currentTarget.selectionStart;
        const end = event.currentTarget.selectionEnd;
        onPaste?.(value.slice(0, start) + pasted + value.slice(end));
      };

      return (
        <textarea
          aria-label="JSON editor"
          autoFocus
          data-font-scale={fontScale}
          placeholder="Paste JSON here"
          value={value}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
            onChange?.(event.currentTarget.value)
          }
          onPaste={handlePaste}
          onKeyDown={(event) => {
            if (!(event.ctrlKey || event.metaKey)) return;
            if (event.key === "=" || event.key === "+") onZoomCommand?.("increase");
            if (event.key === "-") onZoomCommand?.("decrease");
            if (event.key === "0") onZoomCommand?.("reset");
          }}
        />
      );
    },
  ),
}));

function editor() {
  return screen.getByLabelText<HTMLTextAreaElement>("JSON editor");
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Opens the ⋯ menu and picks an item (its accessible name also contains the shortcut). */
function chooseMenuItem(name: string) {
  fireEvent.click(screen.getByRole("button", { name: "More actions" }));
  fireEvent.click(screen.getByRole("menuitem", { name: new RegExp(`^${escapeRegExp(name)}`) }));
}

function pasteJson(value: string) {
  fireEvent.paste(editor(), {
    clipboardData: {
      getData: () => value,
    },
  });
}

describe("PopupApp", () => {
  const writeText = vi.fn<(value: string) => Promise<void>>();

  beforeEach(() => {
    writeText.mockReset();
    writeText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
  });

  it("opens empty with the editor focused", () => {
    render(<PopupApp />);

    expect(editor()).toHaveFocus();
    expect(screen.getByText("Paste JSON to start")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy" })).toBeDisabled();
  });

  it("can open an empty popup as a blank workspace", async () => {
    const openWorkspace = vi.fn<NonNullable<PopupAppProps["openWorkspace"]>>();
    openWorkspace.mockResolvedValue(undefined);
    render(<PopupApp openWorkspace={openWorkspace} />);

    fireEvent.click(screen.getByRole("button", { name: "Open workspace" }));

    await waitFor(() =>
      expect(openWorkspace).toHaveBeenCalledWith({ mode: "panes", source: "" }),
    );
  });

  it("formats the complete document after a valid paste", () => {
    render(<PopupApp />);

    pasteJson('{"ok":true,"items":[1,2]}');

    expect(editor()).toHaveValue(`{
  "ok": true,
  "items": [
    1,
    2
  ]
}`);
    expect(screen.getByText("Valid JSON")).toBeInTheDocument();
  });

  it("preserves invalid pasted text and shows an error", () => {
    render(<PopupApp />);

    pasteJson('{"ok": }');

    expect(editor()).toHaveValue('{"ok": }');
    expect(screen.getByText("Invalid JSON")).toBeInTheDocument();
    expect(screen.getByText(/unexpected/i)).toBeInTheDocument();
  });

  it("does not reformat ordinary edits", () => {
    render(<PopupApp />);
    pasteJson('{"ok":true}');

    fireEvent.change(editor(), { target: { value: '{"ok": true,}' } });

    expect(editor()).toHaveValue('{"ok": true,}');
    expect(screen.getByText("Edited · switch view to re-check")).toBeInTheDocument();
  });

  it("keeps formatted edits exact until formatted is selected again", () => {
    render(<PopupApp />);
    pasteJson('{"ok":true}');
    expect(editor()).not.toHaveAttribute("readonly");

    fireEvent.change(editor(), { target: { value: '{\n "ok": false\n}' } });
    expect(editor()).toHaveValue('{\n "ok": false\n}');

    fireEvent.click(screen.getByRole("button", { name: "Original" }));
    expect(editor()).toHaveValue('{\n "ok": false\n}');
    fireEvent.click(screen.getByRole("button", { name: "Formatted" }));
    expect(editor()).toHaveValue('{\n  "ok": false\n}');
  });

  it("shows minified JSON when Minified is selected", () => {
    render(<PopupApp />);
    pasteJson('{"ok": true, "items": [1, 2]}');

    fireEvent.click(screen.getByRole("button", { name: "Minified" }));
    expect(editor()).toHaveValue('{"ok":true,"items":[1,2]}');
    expect(screen.getByRole("button", { name: "Minified" })).toHaveAttribute("aria-pressed", "true");
  });

  it("restores, changes, resets, and keeps zoom in memory after storage failure", () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockReturnValue("120");
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    render(<PopupApp />);
    expect(editor()).toHaveAttribute("data-font-scale", "120");

    chooseMenuItem("Increase editor zoom");
    expect(editor()).toHaveAttribute("data-font-scale", "130");
    chooseMenuItem("Reset editor zoom");
    expect(editor()).toHaveAttribute("data-font-scale", "100");

    setItem.mockImplementation(() => { throw new Error("blocked"); });
    fireEvent.keyDown(editor(), { key: "=", ctrlKey: true });
    expect(editor()).toHaveAttribute("data-font-scale", "110");
    fireEvent.keyDown(editor(), { key: "0", ctrlKey: true });
    expect(editor()).toHaveAttribute("data-font-scale", "100");
    getItem.mockRestore();
    setItem.mockRestore();
  });

  it("clears the document and restores focus", () => {
    render(<PopupApp />);
    pasteJson('{"ok":true}');

    chooseMenuItem("Clear");

    expect(editor()).toHaveValue("");
    expect(editor()).toHaveFocus();
    expect(screen.getByText("Paste JSON to start")).toBeInTheDocument();
  });

  it("copies the current document and confirms success", async () => {
    render(<PopupApp />);
    pasteJson('{"ok":true}');

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(`{
  "ok": true
}`),
    );
    expect(
      await screen.findByRole("button", { name: "Copied" }),
    ).toBeInTheDocument();
  });

  it("reports clipboard failures without losing the document", async () => {
    writeText.mockRejectedValue(new Error("Clipboard unavailable"));
    render(<PopupApp />);
    pasteJson('{"ok":true}');

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    expect(await screen.findByText("Copy failed")).toBeInTheDocument();
    expect(editor()).toHaveValue(`{
  "ok": true
}`);
  });

  it("keeps the original paste available and opens it in the workspace", async () => {
    const openWorkspace = vi.fn<NonNullable<PopupAppProps["openWorkspace"]>>();
    openWorkspace.mockResolvedValue(undefined);
    render(<PopupApp openWorkspace={openWorkspace} />);
    pasteJson('{"ok":true}');

    fireEvent.click(screen.getByRole("button", { name: "Original" }));
    expect(editor()).toHaveValue('{"ok":true}');

    fireEvent.click(screen.getByRole("button", { name: "Open workspace" }));
    await waitFor(() =>
      expect(openWorkspace).toHaveBeenCalledWith({ mode: "panes", source: '{"ok":true}' }),
    );
  });

  it("uses canonical source for panes and visible source for comparison", async () => {
    const openWorkspace = vi.fn<NonNullable<PopupAppProps["openWorkspace"]>>().mockResolvedValue(undefined);
    render(<PopupApp openWorkspace={openWorkspace} />);
    pasteJson('{"ok":true}');

    fireEvent.click(screen.getByRole("button", { name: "Open workspace" }));
    await waitFor(() => expect(openWorkspace).toHaveBeenCalledWith({
      mode: "panes", source: '{"ok":true}',
    }));

    chooseMenuItem("Compare JSON");
    await waitFor(() => expect(openWorkspace).toHaveBeenCalledWith({
      mode: "comparison", responseA: '{\n  "ok": true\n}',
    }));

    fireEvent.click(screen.getByRole("button", { name: "Original" }));
    chooseMenuItem("Compare JSON");
    await waitFor(() => expect(openWorkspace).toHaveBeenLastCalledWith({
      mode: "comparison", responseA: '{"ok":true}',
    }));
  });

  it("finds matches, steps through them and shows the match path", () => {
    render(<PopupApp />);
    pasteJson('{"users":[{"city":"Jakarta"},{"city":"Bandung"},{"city":"Jakarta"}]}');

    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    const input = screen.getByRole("textbox", { name: "Find" });
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: "jakarta" } });

    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy path $.users[0].city" })).toBeInTheDocument();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy path $.users[2].city" })).toBeInTheDocument();
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    expect(screen.getByText("1 / 2")).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("search")).not.toBeInTheDocument();
  });

  it("shows only matching records read-only and copies them as plain JSON", async () => {
    render(<PopupApp />);
    pasteJson('{"users":[{"id":1,"city":"Jakarta"},{"id":2,"city":"Bandung"}]}');
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Find" }), { target: { value: "bandung" } });
    fireEvent.click(screen.getByRole("button", { name: "Only matching" }));

    // Variant B by default: the record's other fields stay, with its original index.
    expect(editor().value).toContain("{ // [1]");
    expect(editor().value).toContain('"id": 2');
    expect(screen.getByText(/Showing 1 match/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Hide context fields" }));
    expect(editor().value).not.toContain('"id": 2');

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('{\n  "users": [\n    {\n      "city": "Bandung"\n    }\n  ]\n}'));

    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(editor().value).toContain('"Jakarta"');
  });

  it("reports an invalid regular expression without throwing", () => {
    render(<PopupApp />);
    pasteJson('{"a":1}');
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    fireEvent.click(screen.getByRole("button", { name: "Use regular expression" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Find" }), { target: { value: "(" } });
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid regular expression");
  });
});

describe("PopupApp paste history", () => {
  const saved = [
    { id: "b", text: '{"b":2}', savedAt: 2 },
    { id: "a", text: '{"a":1}', savedAt: 1 },
  ];

  beforeEach(() => localStorage.clear());

  function rememberOn() {
    localStorage.setItem(REMEMBER_PASTES_STORAGE_KEY, "true");
  }

  function openHistory() {
    chooseMenuItem("Paste history");
  }

  it("has no History menu item without a store", () => {
    render(<PopupApp />);
    fireEvent.click(screen.getByRole("button", { name: "More actions" }));
    expect(screen.queryByRole("menuitem", { name: /^Paste history/ })).not.toBeInTheDocument();
  });

  it("restores the newest saved paste when remembering", async () => {
    rememberOn();
    render(<PopupApp historyStore={memoryHistoryStore(saved)} />);

    await waitFor(() => expect(editor()).toHaveValue('{\n  "b": 2\n}'));
  });

  it("saves nothing until Remember pastes is ticked, then saves the current JSON", async () => {
    const store = memoryHistoryStore();
    render(<PopupApp historyStore={store} />);

    pasteJson('{"a":1}');
    expect(store.save).not.toHaveBeenCalled();
    expect(store.load).not.toHaveBeenCalled();

    openHistory();
    fireEvent.click(screen.getByRole("switch", { name: "Remember pastes" }));

    await waitFor(() => expect(store.entries.map(({ text }) => text)).toEqual(['{"a":1}']));
    expect(localStorage.getItem(REMEMBER_PASTES_STORAGE_KEY)).toBe("true");
  });

  it("saves a paste and updates it after edits", async () => {
    rememberOn();
    const store = memoryHistoryStore();
    render(<PopupApp historyStore={store} />);
    await waitFor(() => expect(store.load).toHaveBeenCalled());

    pasteJson('{"a":1}');
    await waitFor(() => expect(store.entries[0]?.text).toBe('{"a":1}'));

    fireEvent.change(editor(), { target: { value: '{"a":2}' } });
    await waitFor(() => expect(store.entries[0]?.text).toBe('{"a":2}'));
    expect(store.entries).toHaveLength(1);
  });

  it("saves a pending edit immediately when the popup is hidden", async () => {
    rememberOn();
    const store = memoryHistoryStore();
    render(<PopupApp historyStore={store} />);
    await waitFor(() => expect(store.load).toHaveBeenCalled());
    pasteJson('{"a":1}');
    await waitFor(() => expect(store.entries[0]?.text).toBe('{"a":1}'));

    fireEvent.change(editor(), { target: { value: '{"a":2}' } });
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });

    await waitFor(() => expect(store.entries[0]?.text).toBe('{"a":2}'), { timeout: 200 });
  });

  it("keeps a pending edit when another paste follows within the debounce", async () => {
    rememberOn();
    const store = memoryHistoryStore();
    render(<PopupApp historyStore={store} />);
    await waitFor(() => expect(store.load).toHaveBeenCalled());
    pasteJson('{"a":1}');

    fireEvent.change(editor(), { target: { value: '{"a":2}' } });
    editor().setSelectionRange(0, editor().value.length);
    pasteJson('{"b":1}');

    await waitFor(() => expect(store.entries.map(({ text }) => text)).toEqual(['{"b":1}', '{"a":2}']));
  });

  it("keeps a pending edit when the same entry is picked from the list", async () => {
    rememberOn();
    const store = memoryHistoryStore();
    render(<PopupApp historyStore={store} />);
    await waitFor(() => expect(store.load).toHaveBeenCalled());
    pasteJson('{"a":1}');

    fireEvent.change(editor(), { target: { value: '{"a":2}' } });
    openHistory();
    fireEvent.click(screen.getByRole("button", { name: /\{"a":1\}/ }));

    expect(editor()).toHaveValue('{\n  "a": 2\n}');
    await waitFor(() => expect(store.entries.map(({ text }) => text)).toEqual(['{"a":2}']));
  });

  it("stops updating the saved paste after Clear", async () => {
    rememberOn();
    const store = memoryHistoryStore();
    render(<PopupApp historyStore={store} />);
    await waitFor(() => expect(store.load).toHaveBeenCalled());

    pasteJson('{"a":1}');
    chooseMenuItem("Clear");
    fireEvent.change(editor(), { target: { value: '{"z":0}' } });
    await act(() => new Promise((resolve) => setTimeout(resolve, 600)));

    expect(store.entries.map(({ text }) => text)).toEqual(['{"a":1}']);
  });

  it("loads an older paste from the list", async () => {
    rememberOn();
    const store = memoryHistoryStore(saved);
    render(<PopupApp historyStore={store} />);
    await waitFor(() => expect(editor()).toHaveValue('{\n  "b": 2\n}'));

    openHistory();
    fireEvent.click(screen.getByRole("button", { name: /\{"a":1\}/ }));

    expect(editor()).toHaveValue('{\n  "a": 1\n}');
    expect(screen.queryByRole("dialog", { name: "Paste history" })).not.toBeInTheDocument();
    await waitFor(() => expect(store.entries[0].id).toBe("a"));
  });

  it("closes the panel with Escape from the focused switch and refocuses the editor", async () => {
    rememberOn();
    render(<PopupApp historyStore={memoryHistoryStore(saved)} />);
    await waitFor(() => expect(editor()).toHaveValue('{\n  "b": 2\n}'));

    openHistory();
    const toggle = screen.getByRole("switch", { name: "Remember pastes" });
    expect(toggle).toHaveFocus();

    fireEvent.keyDown(toggle, { key: "Escape" });

    expect(screen.queryByRole("dialog", { name: "Paste history" })).not.toBeInTheDocument();
    expect(editor()).toHaveFocus();
  });

  it("deletes all history when Remember pastes is unticked", async () => {
    rememberOn();
    const store = memoryHistoryStore(saved);
    render(<PopupApp historyStore={store} />);
    await waitFor(() => expect(editor()).toHaveValue('{\n  "b": 2\n}'));

    openHistory();
    fireEvent.click(screen.getByRole("switch", { name: "Remember pastes" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete and turn off" }));

    await waitFor(() => expect(store.clear).toHaveBeenCalled());
    expect(store.entries).toEqual([]);
    expect(localStorage.getItem(REMEMBER_PASTES_STORAGE_KEY)).toBe("false");
    expect(screen.getByRole("switch", { name: "Remember pastes" })).toHaveAttribute("aria-checked", "false");
  });

  it("keeps working and reports when the store fails", async () => {
    rememberOn();
    const store = memoryHistoryStore();
    store.load.mockRejectedValue(new Error("blocked"));
    render(<PopupApp historyStore={store} />);

    openHistory();
    expect(await screen.findByRole("alert")).toHaveTextContent("History unavailable");
    pasteJson('{"a":1}');
    expect(editor()).toHaveValue('{\n  "a": 1\n}');
  });
});
