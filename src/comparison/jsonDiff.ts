import { isJsonNumber, isRawNumber, sameJsonNumber } from "../json/losslessJson";
import type { ComparisonSide } from "./types";

export type DifferenceKind = "type" | "value" | "missing";
/** One aligned display row. `null` is a filler line on the side that lacks the content. */
export interface DiffRow {
  a: string | null; b: string | null;
  lineA?: number; lineB?: number;
  differenceId?: string;
}
export interface JsonDifference {
  id: string; kind: DifferenceKind; path: string;
  /** Index of the first row belonging to this difference. */
  row: number;
  missingFrom?: ComparisonSide;
  /** For a missing entry: the path of the object or array it is missing from. */
  parent?: string;
  message: string;
}
export interface JsonDiffResult { rows: DiffRow[]; differences: JsonDifference[]; }

type Json = unknown;
const INDENT = "  ";
export const typeName = (value: Json) => value === null ? "null" : Array.isArray(value) ? "array" : isRawNumber(value) ? "number" : typeof value;
const isContainer = (value: Json): value is Record<string, Json> | Json[] => typeof value === "object" && value !== null && !isRawNumber(value);
const sameValue = (a: Json, b: Json) => isJsonNumber(a) && isJsonNumber(b) ? sameJsonNumber(a, b) : Object.is(a, b);
const entriesOf = (value: Record<string, Json> | Json[]): [string | number, Json][] =>
  Array.isArray(value) ? value.map((item, index) => [index, item]) : Object.keys(value).sort().map((key) => [key, value[key]]);
const keyPrefix = (key: string | number) => typeof key === "number" ? "" : `${JSON.stringify(key)}: `;
/** Same format as `formatJsonPath`: `$.users[2]["odd key"]`. */
const childPath = (path: string, key: string | number) =>
  typeof key === "number" ? `${path}[${key}]`
  : /^[A-Za-z_$][\w$]*$/.test(key) ? `${path}.${key}`
  : `${path}[${JSON.stringify(key)}]`;

/** Pretty-prints `value` with sorted keys; `prefix` is the `"key": ` part, `suffix` the trailing comma. */
function renderLines(value: Json, indent: string, prefix: string, suffix: string): string[] {
  if (!isContainer(value)) return [`${indent}${prefix}${JSON.stringify(value)}${suffix}`];
  const [open, close] = Array.isArray(value) ? ["[", "]"] : ["{", "}"];
  const entries = entriesOf(value);
  if (!entries.length) return [`${indent}${prefix}${open}${close}${suffix}`];
  return [`${indent}${prefix}${open}`,
    ...entries.flatMap(([key, item], index) =>
      renderLines(item, indent + INDENT, keyPrefix(key), index < entries.length - 1 ? "," : "")),
    `${indent}${close}${suffix}`];
}

const PREVIEW_LENGTH = 60;
/** Short form of a value; long lines are clipped in the columns, so this is where users read them. */
const preview = (value: Json) => {
  if (Array.isArray(value)) return `an array of ${value.length}`;
  if (isContainer(value)) return "an object";
  const text = JSON.stringify(value);
  return text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1)}…` : text;
};

/** Explains a type or value mismatch in the differences list: `boolean on the left, string on the right`, `1 → 2`. */
export function describeMismatch(left: Json, right: Json): string {
  if (typeName(left) !== typeName(right)) return `${typeName(left)} on the left, ${typeName(right)} on the right`;
  return `${preview(left)} → ${preview(right)}`;
}

export function diffJson(left: Json, right: Json): JsonDiffResult {
  const rows: DiffRow[] = [];
  const differences: JsonDifference[] = [];
  const lines = { a: 0, b: 0 };
  const push = (linesA: string[] | null, linesB: string[] | null, differenceId?: string) => {
    const count = Math.max(linesA?.length ?? 0, linesB?.length ?? 0);
    for (let index = 0; index < count; index += 1) {
      const a = linesA?.[index] ?? null, b = linesB?.[index] ?? null;
      rows.push({ a, b, differenceId,
        ...(a !== null ? { lineA: ++lines.a } : {}), ...(b !== null ? { lineB: ++lines.b } : {}) });
    }
  };
  const add = (difference: Omit<JsonDifference, "id" | "row">, linesA: string[] | null, linesB: string[] | null) => {
    const id = `difference-${differences.length + 1}`;
    differences.push({ id, row: rows.length, ...difference });
    push(linesA, linesB, id);
  };
  const walk = (a: Json, b: Json, indent: string, prefix: string, suffixA: string, suffixB: string, path: string) => {
    const sameContainer = isContainer(a) && isContainer(b) && Array.isArray(a) === Array.isArray(b);
    if (!sameContainer || (!entriesOf(a).length && !entriesOf(b).length)) {
      const linesA = renderLines(a, indent, prefix, suffixA), linesB = renderLines(b, indent, prefix, suffixB);
      if (sameValue(a, b) || (sameContainer)) push(linesA, linesB);
      else add({ kind: typeName(a) === typeName(b) ? "value" : "type", path,
        message: describeMismatch(a, b) }, linesA, linesB);
      return;
    }
    const [open, close] = Array.isArray(a) ? ["[", "]"] : ["{", "}"];
    const entriesA = new Map(entriesOf(a)), entriesB = new Map(entriesOf(b));
    const keys = Array.isArray(a)
      ? Array.from({ length: Math.max(entriesA.size, entriesB.size) }, (_, index) => index)
      : [...new Set([...entriesA.keys(), ...entriesB.keys()])].sort();
    const lastA = [...entriesA.keys()].at(-1), lastB = [...entriesB.keys()].at(-1);
    push([`${indent}${prefix}${open}`], [`${indent}${prefix}${open}`]);
    for (const key of keys) {
      const next = childPath(path, key), childIndent = indent + INDENT, childPrefix = keyPrefix(key);
      const commaA = key === lastA ? "" : ",", commaB = key === lastB ? "" : ",";
      // Array elements are named by their value ("editor" is missing on the right), properties by key.
      const missing = (value: Json, side: "left" | "right") => Array.isArray(a)
        ? `${preview(value)} is missing on the ${side}`
        : `Missing property ${JSON.stringify(key)} from the object on the ${side} side`;
      if (!entriesA.has(key)) {
        add({ kind: "missing", path: next, parent: path, missingFrom: "a", message: missing(entriesB.get(key), "left") },
          null, renderLines(entriesB.get(key), childIndent, childPrefix, commaB));
      } else if (!entriesB.has(key)) {
        add({ kind: "missing", path: next, parent: path, missingFrom: "b", message: missing(entriesA.get(key), "right") },
          renderLines(entriesA.get(key), childIndent, childPrefix, commaA), null);
      } else {
        walk(entriesA.get(key), entriesB.get(key), childIndent, childPrefix, commaA, commaB, next);
      }
    }
    push([`${indent}${close}${suffixA}`], [`${indent}${close}${suffixB}`]);
  };
  walk(left, right, "", "", "", "", "$");
  return { rows, differences };
}
