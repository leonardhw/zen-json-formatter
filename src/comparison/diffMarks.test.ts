import { describe, expect, it } from "vitest";
import { sideMarks } from "./diffMarks";
import { diffJson } from "./jsonDiff";

const a = '{\n  "id": 1,\n  "roles": ["admin", "editor"],\n  "active": true,\n  "score": 42\n}';
const b = '{\n  "id": 2,\n  "roles": ["admin"],\n  "active": "true",\n  "plan": "pro"\n}';
const { differences } = diffJson(JSON.parse(a), JSON.parse(b));
const text = (source: string, mark: { from: number; to: number }) => source.slice(mark.from, mark.to);

describe("sideMarks", () => {
  it("marks each difference where it sits in that side's own text, coloured by kind", () => {
    const left = sideMarks(a, differences, undefined, "a");
    expect(left.marks.map((mark) => [mark.kind, text(a, mark)])).toEqual([
      ["value", '"id": 1'],
      ["removed", '"editor"'],
      ["type", '"active": true'],
      ["removed", '"score": 42'],
    ]);
    const right = sideMarks(b, differences, undefined, "b");
    expect(right.marks.map((mark) => [mark.kind, text(b, mark)])).toEqual([
      ["value", '"id": 2'],
      ["type", '"active": "true"'],
      ["added", '"plan": "pro"'],
    ]);
  });

  it("flags the selected difference and scrolls to it, or to its parent on the side that lacks it", () => {
    const missing = differences.find((item) => item.path === "$.roles[1]")!;
    const left = sideMarks(a, differences, missing.id, "a");
    expect(left.marks.filter((mark) => mark.selected).map((mark) => text(a, mark))).toEqual(['"editor"']);
    expect(left.focus).toBe(a.indexOf('"editor"'));
    const right = sideMarks(b, differences, missing.id, "b");
    expect(right.marks.some((mark) => mark.selected)).toBe(false);
    expect(right.focus).toBe(b.indexOf('"roles"'));
  });
});
