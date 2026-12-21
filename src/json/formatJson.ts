import { isRawNumber, parseJson } from "./losslessJson";
import { serializeJson, type SerializeOptions } from "./serializeJson";

export type FormatJsonResult =
  | { status: "empty" }
  | { status: "valid"; formatted: string }
  | { status: "invalid"; source: string; error: Error };

const MAX_UNWRAP_DEPTH = 5;

function looksLikeContainer(text: string): boolean {
  const trimmed = text.trim();
  return (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  );
}

// A string whose content is itself a JSON object/array (stringified or
// double-encoded JSON) is replaced by the parsed content. Plain strings stay.
function unwrapStringified(value: unknown): unknown {
  let current = value;
  for (let depth = 0; depth < MAX_UNWRAP_DEPTH; depth += 1) {
    if (typeof current !== "string") return current;
    const trimmed = current.trim();
    const quoted = trimmed.length > 1 && trimmed.startsWith('"') && trimmed.endsWith('"');
    if (!quoted && !looksLikeContainer(trimmed)) return current;
    try {
      const parsed: unknown = parseJson(trimmed);
      // A quoted string only counts as an extra layer when it wraps more JSON.
      if (quoted && !(typeof parsed === "string" && (looksLikeContainer(parsed) || parsed.trim().startsWith('"')))) {
        return current;
      }
      current = parsed;
    } catch {
      return current;
    }
  }
  return current;
}

// Escaped JSON pasted without its outer quotes, e.g. {\"a\":1}.
function parseEscaped(source: string): unknown {
  try {
    return parseJson(source);
  } catch (error) {
    const trimmed = source.trim();
    if (looksLikeContainer(trimmed) && trimmed.includes('\\"')) {
      try {
        return parseJson(JSON.parse(`"${trimmed.replace(/(?<!\\)"/g, '\\"')}"`) as string);
      } catch {
        // fall through to the original error
      }
    }
    throw error;
  }
}

// Unwraps stringified JSON at every depth, e.g. ["{\"a\":1}"] or {"payload":"{\"a\":1}"}.
// Containers are edited in place (they are fresh from the parser), which also keeps a
// "__proto__" key as plain data.
function unwrapNested(value: unknown): unknown {
  const current = unwrapStringified(value);
  if (Array.isArray(current)) {
    for (let i = 0; i < current.length; i += 1) current[i] = unwrapNested(current[i]);
  } else if (current !== null && typeof current === "object" && !isRawNumber(current)) {
    const record = current as Record<string, unknown>;
    for (const key of Object.keys(record)) record[key] = unwrapNested(record[key]);
  }
  return current;
}

/** Parses a pasted document: lossless numbers, escaped and stringified JSON unwrapped at any depth. Throws on invalid JSON. */
export const parseDocument = (source: string): unknown => unwrapNested(parseEscaped(source));

export function formatJson(source: string, indent = 2): FormatJsonResult {
  if (source.trim() === "") {
    return { status: "empty" };
  }

  try {
    return {
      status: "valid",
      formatted: JSON.stringify(parseDocument(source), null, indent),
    };
  } catch (error) {
    return {
      status: "invalid",
      source,
      error: error instanceof Error ? error : new Error("Unable to parse JSON"),
    };
  }
}

/** Like `formatJson`, but writes the parsed document in any layout, optionally with sorted keys. */
export function formatJsonLayout(source: string, options: SerializeOptions): FormatJsonResult {
  if (source.trim() === "") {
    return { status: "empty" };
  }

  try {
    return { status: "valid", formatted: serializeJson(parseDocument(source), options) };
  } catch (error) {
    return {
      status: "invalid",
      source,
      error: error instanceof Error ? error : new Error("Unable to parse JSON"),
    };
  }
}
