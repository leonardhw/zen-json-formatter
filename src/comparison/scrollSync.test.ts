import { describe, expect, it } from "vitest";
import { lineAnchors, mapLine } from "./scrollSync";

const pretty = (value: unknown) => JSON.stringify(value, null, 2);

describe("lineAnchors", () => {
  it("pairs the lines where the same JSON path starts and ends on both sides", () => {
    const a = pretty({ id: 1, roles: ["admin", "editor"], active: true });
    const b = pretty({ id: 2, roles: ["admin"], active: "true" });
    // a: 1 {  2 id  3 roles [  4 admin  5 editor  6 ],  7 active  8 }
    // b: 1 {  2 id  3 roles [  4 admin  5 ],  6 active  7 }
    expect(lineAnchors(a, b)).toEqual([
      { a: 1, b: 1 }, { a: 2, b: 2 }, { a: 3, b: 3 }, { a: 4, b: 4 }, { a: 6, b: 5 }, { a: 7, b: 6 }, { a: 8, b: 7 },
    ]);
  });

  it("keeps the anchors in order on both sides when keys are reordered", () => {
    const anchors = lineAnchors(pretty({ a: 1, b: 2, c: 3 }), pretty({ c: 3, b: 2, a: 1 }));
    for (let index = 1; index < anchors.length; index += 1) {
      expect(anchors[index].a).toBeGreaterThan(anchors[index - 1].a);
      expect(anchors[index].b).toBeGreaterThan(anchors[index - 1].b);
    }
  });

  it("has no anchors for an empty side", () => {
    expect(lineAnchors("", pretty({ a: 1 }))).toEqual([]);
  });
});

describe("mapLine", () => {
  const a = pretty({ id: 1, name: "Ada", score: [1, 2, 3, 4], plan: "pro", active: true });
  const b = pretty({ id: 1, name: "Ada", plan: "pro", active: true });
  // a: 1 {  2 id  3 name  4 score [  5 1  6 2  7 3  8 4  9 ],  10 plan  11 active  12 }
  // b: 1 {  2 id  3 name  4 plan  5 active  6 }
  const anchors = lineAnchors(a, b);

  it("maps matched lines onto their counterparts in both directions", () => {
    expect(mapLine(anchors, 2, "a")).toBe(2);
    expect(mapLine(anchors, 10, "a")).toBe(4);
    expect(mapLine(anchors, 4, "b")).toBe(10);
    expect(mapLine(anchors, 12, "a")).toBe(6);
  });

  it("interpolates inside a run that exists on one side only", () => {
    const inside = [4, 5, 6, 7, 8, 9].map((line) => mapLine(anchors, line, "a"));
    expect(inside[0]).toBeCloseTo(3 + 1 / 7);
    inside.forEach((line, index) => {
      expect(line).toBeGreaterThan(3);
      expect(line).toBeLessThan(4);
      if (index > 0) expect(line).toBeGreaterThan(inside[index - 1]);
    });
    expect(mapLine(anchors, 3.5, "b")).toBeCloseTo(6.5);
  });

  it("follows fractional lines and keeps the offset past the last anchor", () => {
    expect(mapLine(anchors, 2.25, "a")).toBeCloseTo(2.25);
    expect(mapLine(anchors, 14, "a")).toBe(8);
    expect(mapLine([], 7.5, "a")).toBe(7.5);
  });

  it("maps a 5,000-line document quickly", () => {
    const users = Array.from({ length: 700 }, (_, id) => ({ id, name: `User ${id}`, tags: ["a", "b"] }));
    const left = pretty({ users });
    const right = pretty({ users: users.filter((user) => user.id % 7 !== 0) });
    expect(left.split("\n").length).toBeGreaterThan(5000);
    const started = performance.now();
    const big = lineAnchors(left, right);
    for (let line = 1; line < 5000; line += 1) mapLine(big, line + 0.5, "a");
    expect(performance.now() - started).toBeLessThan(500);
    expect(mapLine(big, left.split("\n").length, "a")).toBe(right.split("\n").length);
  });
});
