import { describe, expect, it } from "vitest";
import { parseDocument } from "./formatJson";
import { serializeJson, sortKeysAscending, sortKeysDescending } from "./serializeJson";

const parse = (text: string) => parseDocument(text);

describe("serializeJson", () => {
  it("pretty layout matches JSON.stringify with two spaces", () => {
    const text = '{"a":[1,2,{"b":null}],"c":{},"d":[],"e":"x\\ny"}';
    expect(serializeJson(parse(text), { layout: "pretty" })).toBe(JSON.stringify(JSON.parse(text), null, 2));
  });

  it("minified layout drops every optional space", () => {
    expect(serializeJson(parse('{ "a": [1, 2], "b": { "c": true } }'), { layout: "minified" }))
      .toBe('{"a":[1,2],"b":{"c":true}}');
  });

  it("keeps lossless numbers in every layout", () => {
    const value = parse('{"big":12345678901234567890,"one":1.0}');
    expect(serializeJson(value, { layout: "pretty" })).toContain("12345678901234567890");
    expect(serializeJson(value, { layout: "smart" })).toBe('{ "big": 12345678901234567890, "one": 1.0 }');
    expect(serializeJson(value, { layout: "minified" })).toBe('{"big":12345678901234567890,"one":1.0}');
  });

  describe("smart layout", () => {
    it("puts small arrays and objects on one line", () => {
      expect(serializeJson(parse('{"name":"Richard","hobbies":["Biking","Gaming"],"pos":{"x":1,"y":2}}'), { layout: "smart" }))
        .toBe('{\n  "name": "Richard",\n  "hobbies": ["Biking", "Gaming"],\n  "pos": { "x": 1, "y": 2 }\n}');
    });

    it("writes each record of a long array on its own line, inline", () => {
      const rows = Array.from({ length: 4 }, (_, index) => ({ name: `person-${index}`, age: 20 + index, city: "Atlanta" }));
      const text = serializeJson(rows, { layout: "smart" });
      expect(text.split("\n")).toEqual([
        "[",
        '  { "name": "person-0", "age": 20, "city": "Atlanta" },',
        '  { "name": "person-1", "age": 21, "city": "Atlanta" },',
        '  { "name": "person-2", "age": 22, "city": "Atlanta" },',
        '  { "name": "person-3", "age": 23, "city": "Atlanta" }',
        "]",
      ]);
    });

    it("breaks a container that would exceed the line length", () => {
      const list = Array.from({ length: 30 }, (_, index) => `item-number-${index}`);
      const lines = serializeJson({ list }, { layout: "smart" }).split("\n");
      expect(lines[1]).toBe('  "list": [');
      expect(lines.every((line) => line.length <= 80)).toBe(true);
    });

    it("keeps empty containers short and round-trips to the same data", () => {
      const source = '{"a":{},"b":[],"c":[[1,2],[3,4]],"d":{"e":{"f":{"g":1}}}}';
      const text = serializeJson(parse(source), { layout: "smart" });
      expect(text).toContain('"a": {}');
      expect(text).toContain('"c": [[1, 2], [3, 4]]');
      expect(JSON.parse(text)).toEqual(JSON.parse(source));
    });
  });

  describe("key order", () => {
    it("sorts keys at every depth, naturally, leaving arrays in order", () => {
      const value = parse('{"b":1,"item10":{"z":1,"a":2},"item2":[{"y":1,"x":2}],"a":0}');
      const text = serializeJson(value, { layout: "minified", keyOrder: sortKeysAscending });
      expect(text).toBe('{"a":0,"b":1,"item2":[{"x":2,"y":1}],"item10":{"a":2,"z":1}}');
    });

    it("sorts descending, including integer-like keys that JS objects would reorder", () => {
      const text = serializeJson(parse('{"2":"b","10":"c","1":"a"}'), { layout: "minified", keyOrder: sortKeysDescending });
      expect(text).toBe('{"10":"c","2":"b","1":"a"}');
    });
  });
});
