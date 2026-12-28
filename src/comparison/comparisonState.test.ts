import { describe, expect, it } from "vitest";
import {
  clearComparisonSide, createComparisonState, editComparisonSide, pasteComparisonSide, prettifyComparisonSide, refreshComparison,
  layoutComparisonSide, selectAdjacentDifference, selectDifference, showDifferenceKind, swapComparisonSides, visibleDifferences,
} from "./comparisonState";
import { sortKeysAscending } from "../json/serializeJson";

const ready = (a: string, b: string) => editComparisonSide(createComparisonState(a), "b", b);

describe("comparison state", () => {
  it("starts with Response A prefilled and nothing compared", () => {
    expect(createComparisonState("{}")).toEqual({ a: "{}", b: "", errors: [], hiddenKinds: [] });
  });

  it("compares only when both sides hold valid JSON, reporting invalid sides", () => {
    expect(refreshComparison(ready('{"a":1}', ""))).toMatchObject({ errors: [], result: undefined });
    const invalid = refreshComparison(ready('{"a":}', '{"a":1}'));
    expect(invalid.result).toBeUndefined();
    expect(invalid.errors).toMatchObject([{ side: "a", line: 1 }]);
    expect(editComparisonSide(invalid, "a", "{}").errors).toEqual([]);
  });

  it("produces a result, selects the first difference and keeps the selection while it still exists", () => {
    const state = refreshComparison(ready('{"a":1,"b":"x"}', '{"a":"1","b":"y"}'));
    expect(state.result?.differences).toHaveLength(2);
    expect(state.selectedDifferenceId).toBe(state.result?.differences[0].id);
    const second = selectDifference(state, state.result!.differences[1].id);
    expect(refreshComparison(editComparisonSide(second, "b", '{"a":"1","b":"z"}')).selectedDifferenceId)
      .toBe(state.result!.differences[1].id);
    expect(refreshComparison(editComparisonSide(second, "b", '{"a":1,"b":"x"}'))).toMatchObject({
      selectedDifferenceId: undefined, result: { differences: [] },
    });
  });

  it("lists differences in document order, entries only on the right after their left-side neighbours", () => {
    const state = refreshComparison(ready(
      '{"id":1,"roles":["admin","editor"],"active":true,"score":42}',
      '{"id":2,"roles":["admin"],"active":"true","plan":"pro"}',
    ));
    expect(state.result!.differences.map((item) => item.path)).toEqual(["$.id", "$.roles[1]", "$.active", "$.score", "$.plan"]);
    expect(state.selectedDifferenceId).toBe(state.result!.differences[0].id);
  });

  it("filters to one kind at a time and navigates only visible differences", () => {
    const state = refreshComparison(ready('{"a":1,"b":"x","c":true}', '{"a":"1","b":"y","c":false}'));
    const [type, valueB, valueC] = state.result!.differences;
    const values = showDifferenceKind(state, "value");
    expect(values.hiddenKinds).toEqual(["type", "missing"]);
    expect(visibleDifferences(values).map((item) => item.id)).toEqual([valueB.id, valueC.id]);
    expect(values.selectedDifferenceId).toBe(valueB.id);
    expect(selectAdjacentDifference(values, -1).selectedDifferenceId).toBe(valueC.id);
    expect(selectAdjacentDifference(selectAdjacentDifference(values, 1), 1).selectedDifferenceId).toBe(valueB.id);
    const all = showDifferenceKind(selectDifference(values, valueC.id), "all");
    expect(all.hiddenKinds).toEqual([]);
    expect(all.selectedDifferenceId).toBe(valueC.id);
    expect(showDifferenceKind(all, "type").selectedDifferenceId).toBe(type.id);
  });

  it("prettifies one side in place, or reports why it cannot", () => {
    const state = ready('{"b":1,"a":[1]}', '{"a":}');
    expect(prettifyComparisonSide(state, "a")).toMatchObject({ a: '{\n  "b": 1,\n  "a": [\n    1\n  ]\n}', b: '{"a":}', errors: [] });
    const invalid = prettifyComparisonSide(state, "b");
    expect(invalid.b).toBe('{"a":}');
    expect(invalid.errors.map((error) => error.side)).toEqual(["b"]);
  });

  it("prettifies a paste like the panes do, keeping number literals exact, and keeps invalid pastes as they are", () => {
    const pasted = pasteComparisonSide(createComparisonState(), "a", '{"id":12345678901234567890,"total":1.10,"tags":["x"]}');
    expect(pasted.a).toBe('{\n  "id": 12345678901234567890,\n  "total": 1.10,\n  "tags": [\n    "x"\n  ]\n}');
    expect(pasteComparisonSide(pasted, "b", '{"a":}').b).toBe('{"a":}');
    expect(pasteComparisonSide(pasted, "b", "").b).toBe("");
  });

  it("swaps and clears sides", () => {
    const state = refreshComparison(ready("A", "{}"));
    const swapped = swapComparisonSides(state);
    expect(swapped).toMatchObject({ a: "{}", b: "A" });
    expect(swapped.errors.map((error) => error.side)).toEqual(["b"]);
    expect(clearComparisonSide(state, "a").a).toBe("");
  });
});

describe("layoutComparisonSide", () => {
  it("rewrites one side as smart or minified JSON and sorts keys", () => {
    const state = createComparisonState('{"b":[1,2],"a":{"y":1,"x":2}}');
    expect(layoutComparisonSide(state, "a", { layout: "smart" }).a).toBe('{\n  "b": [1, 2],\n  "a": { "y": 1, "x": 2 }\n}');
    expect(layoutComparisonSide(state, "a", { layout: "minified" }).a).toBe('{"b":[1,2],"a":{"y":1,"x":2}}');
    expect(layoutComparisonSide(state, "a", { layout: "minified", keyOrder: sortKeysAscending }).a).toBe('{"a":{"x":2,"y":1},"b":[1,2]}');
  });

  it("leaves invalid or empty sides alone and reports the error", () => {
    const broken = layoutComparisonSide({ ...createComparisonState("{oops"), b: "" }, "a", { layout: "smart" });
    expect(broken.a).toBe("{oops");
    expect(broken.errors).toHaveLength(1);
    expect(layoutComparisonSide(createComparisonState(""), "a", { layout: "smart" })).toEqual(createComparisonState(""));
  });
});
