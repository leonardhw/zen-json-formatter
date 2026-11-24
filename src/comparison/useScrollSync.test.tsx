import { useMemo, useRef, useState } from "react";
import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JsonEditor, type JsonEditorHandle } from "../editor/JsonEditor";
import { lineAnchors } from "./scrollSync";
import { useScrollSync } from "./useScrollSync";

const users = Array.from({ length: 300 }, (_, id) => ({ id, name: `User ${id}`, email: `u${id}@example.com`, tags: ["a"] }));
const A = JSON.stringify({ users }, null, 2);
// Every third user lacks email and tags, so B is shorter and the lines drift apart.
const B = JSON.stringify({ users: users.map((user) => user.id % 3 === 0 ? { id: user.id, name: user.name } : user) }, null, 2);

function Harness() {
  const a = useRef<JsonEditorHandle>(null);
  const b = useRef<JsonEditorHandle>(null);
  const [created, setCreated] = useState(0);
  const anchors = useMemo(() => lineAnchors(A, B), []);
  useScrollSync(a, b, anchors, created);
  return <>
    <JsonEditor ref={a} ariaLabel="A" value={A} onCreated={() => setCreated((count) => count + 1)} />
    <JsonEditor ref={b} ariaLabel="B" value={B} onCreated={() => setCreated((count) => count + 1)} />
  </>;
}

/** jsdom has no layout: give each scroller a size so scroll positions are not clamped to 0. */
function scrollers(container: HTMLElement) {
  const elements = [...container.querySelectorAll<HTMLElement>(".cm-scroller")];
  for (const element of elements) {
    Object.defineProperties(element, {
      clientHeight: { configurable: true, value: 400 },
      scrollHeight: { configurable: true, value: 100_000 },
      clientWidth: { configurable: true, value: 600 },
      scrollWidth: { configurable: true, value: 2_000 },
    });
  }
  return elements;
}

function scroll(element: HTMLElement, top: number, left = 0) {
  element.scrollTop = top;
  element.scrollLeft = left;
  act(() => { fireEvent.scroll(element); });
}

describe("useScrollSync", () => {
  // A hidden or background tab never runs animation frames; syncing must not wait for one.
  beforeEach(() => vi.stubGlobal("requestAnimationFrame", vi.fn(() => 0)));
  afterEach(() => vi.unstubAllGlobals());

  it("scrolls the other side to the corresponding content, both ways, without an echo", () => {
    const { container } = render(<Harness />);
    const [a, b] = scrollers(container);

    scroll(a, 4000, 120);
    expect(b.scrollTop).toBeGreaterThan(0);
    expect(b.scrollTop).toBeLessThan(4000); // B lacks lines above this point, so its content sits higher
    expect(b.scrollLeft).toBe(120);

    // The scroll event B fires for our own update must not move A back.
    const bTop = b.scrollTop;
    act(() => { fireEvent.scroll(b); });
    expect(a.scrollTop).toBe(4000);

    scroll(b, bTop + 2000);
    expect(a.scrollTop).toBeGreaterThan(6000);
    act(() => { fireEvent.scroll(a); });
    expect(b.scrollTop).toBe(bTop + 2000);
  });
});
