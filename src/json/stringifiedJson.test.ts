import { describe, expect, it } from "vitest";
import { formatJson } from "./formatJson";

const SAMPLE =
  '"{\\"cetakan\\":[\\"summary_prescreening.pdf\\"],\\"prakarsa\\":[\\"ktp_pasangan.jpg\\",\\"ktp_debitur.pdf\\"],\\"dokumentasi\\":{\\"dokumentasi_kredit_debitur\\":[\\"swafoto_pasangan.jpg\\",\\"npwp.jpg\\"]},\\"prescreening\\":[\\"prescreening_slik_MKCOBA2105253.pdf\\"]}"';

const EXPECTED = JSON.stringify(
  {
    cetakan: ["summary_prescreening.pdf"],
    prakarsa: ["ktp_pasangan.jpg", "ktp_debitur.pdf"],
    dokumentasi: { dokumentasi_kredit_debitur: ["swafoto_pasangan.jpg", "npwp.jpg"] },
    prescreening: ["prescreening_slik_MKCOBA2105253.pdf"],
  },
  null,
  2,
);

describe("formatJson with stringified JSON", () => {
  it("unwraps a JSON string literal that contains an object", () => {
    expect(formatJson(SAMPLE)).toEqual({ status: "valid", formatted: EXPECTED });
  });

  it("unwraps escaped JSON pasted without the outer quotes", () => {
    expect(formatJson(SAMPLE.slice(1, -1))).toEqual({ status: "valid", formatted: EXPECTED });
  });

  it("unwraps repeatedly for double-encoded JSON", () => {
    const twice = JSON.stringify(JSON.parse(SAMPLE));
    expect(formatJson(JSON.stringify(twice))).toEqual({ status: "valid", formatted: EXPECTED });
  });

  it("minifies the unwrapped value", () => {
    expect(formatJson(SAMPLE, 0)).toEqual({ status: "valid", formatted: JSON.stringify(JSON.parse(JSON.parse(SAMPLE))) });
  });

  it("keeps ordinary strings and scalar-looking strings untouched", () => {
    expect(formatJson('"ready"')).toEqual({ status: "valid", formatted: '"ready"' });
    expect(formatJson('"123"')).toEqual({ status: "valid", formatted: '"123"' });
    expect(formatJson('"{not json}"')).toEqual({ status: "valid", formatted: '"{not json}"' });
  });

  it("still reports the original error for genuinely invalid input", () => {
    const result = formatJson('{\\"a\\": oops}');
    expect(result.status).toBe("invalid");
  });
});
