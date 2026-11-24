/**
 * Lossless JSON numbers. `JSON.parse` turns 12345678901234567890 into 12345678901234567000
 * and 1.0 into 1, so a formatter would silently change the user's data. Number literals whose
 * text would not survive a round trip are kept as `JSON.rawJSON` values instead, which
 * `JSON.stringify` writes back verbatim. Needs Chrome 114+ / Firefox 135+; older engines fall
 * back to plain numbers.
 */

export interface RawNumber {
  readonly rawJSON: string;
}

interface JsonWithRaw {
  rawJSON?: (text: string) => RawNumber;
  isRawJSON?: (value: unknown) => boolean;
}

const json = JSON as unknown as JsonWithRaw;

export function isRawNumber(value: unknown): value is RawNumber {
  return json.isRawJSON?.(value) === true;
}

export function parseJson(text: string): unknown {
  const { rawJSON } = json;
  if (!rawJSON) return JSON.parse(text);
  return JSON.parse(text, (_key, value: unknown, context?: { source?: string }) =>
    typeof value === "number" && context?.source !== undefined && String(value) !== context.source
      ? rawJSON(context.source)
      : value);
}

export const isJsonNumber = (value: unknown): value is number | RawNumber =>
  typeof value === "number" || isRawNumber(value);

/** The literal text of a JSON number as the user wrote it. */
export const numberText = (value: number | RawNumber): string =>
  typeof value === "number" ? String(value) : value.rawJSON;

const INTEGER = /^-?\d+$/;

/** Numeric equality: exact for integers of any size, by double value otherwise (so 1.0 equals 1). */
export function sameJsonNumber(a: unknown, b: unknown): boolean {
  if (!isJsonNumber(a) || !isJsonNumber(b)) return false;
  const textA = numberText(a), textB = numberText(b);
  if (INTEGER.test(textA) && INTEGER.test(textB)) return BigInt(textA) === BigInt(textB);
  return Number(textA) === Number(textB);
}
