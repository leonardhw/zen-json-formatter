import { describe, expect, it } from "vitest";
import { formatJson } from "./formatJson";

const SAMPLE = String.raw`["{\"crs\":{\"maks_plafond\":{\"risk_grade_6\":\"100000000\",\"risk_grade_1_5\":\"150000000\"}},\"payroll\":[\"SPAN\",\"CMS\",\"QLOLA\",\"BRIHC\"],\"produk_type\":[\"briguna karya\"],\"nominal_gaji\":\"<=\",\"prescreening\":[\"HIJAU\"],\"usia_rekening\":{\"baru\":\"6\",\"suplesi\":\"12\"},\"maksimal_plafond\":{\"baru\":\"150000000\",\"suplesi\":\"500000000\"},\"golongan_pekerjaan\":[{\"type\":[\"1\",\"2\",\"3\",\"4\",\"5\"],\"golongan\":\"ASN\"},{\"type\":[\"2\"],\"golongan\":\"BUMS\"}],\"pemutus_autodecision\":{\"pn\":\"00287914\",\"nama\":\"Lalita Devi\",\"jabatan\":\"Senior Manager\",\"kode_jabatan\":\"160\"}}"]`;

const inner = {
  crs: { maks_plafond: { risk_grade_6: "100000000", risk_grade_1_5: "150000000" } },
  payroll: ["SPAN", "CMS", "QLOLA", "BRIHC"],
  produk_type: ["briguna karya"],
  nominal_gaji: "<=",
  prescreening: ["HIJAU"],
  usia_rekening: { baru: "6", suplesi: "12" },
  maksimal_plafond: { baru: "150000000", suplesi: "500000000" },
  golongan_pekerjaan: [
    { type: ["1", "2", "3", "4", "5"], golongan: "ASN" },
    { type: ["2"], golongan: "BUMS" },
  ],
  pemutus_autodecision: { pn: "00287914", nama: "Lalita Devi", jabatan: "Senior Manager", kode_jabatan: "160" },
};

describe("stringified JSON nested inside arrays and objects", () => {
  it("unwraps an object stringified inside an array (real sample)", () => {
    expect(formatJson(SAMPLE)).toEqual({ status: "valid", formatted: JSON.stringify([inner], null, 2) });
  });

  it("unwraps stringified values inside object fields", () => {
    const source = JSON.stringify({ id: 1, payload: JSON.stringify({ a: [1, 2] }), list: JSON.stringify([{ b: 1 }]) });
    expect(formatJson(source, 0)).toEqual({
      status: "valid",
      formatted: '{"id":1,"payload":{"a":[1,2]},"list":[{"b":1}]}',
    });
  });

  it("unwraps double-encoded values inside containers", () => {
    const twice = JSON.stringify(JSON.stringify({ a: 1 }));
    expect(formatJson(JSON.stringify([twice]), 0)).toEqual({ status: "valid", formatted: '[{"a":1}]' });
  });

  it("keeps plain, numeric-looking and invalid-JSON strings untouched", () => {
    const source = '{"a":"100000000","b":"SPAN","c":"{not json}","d":"<=","e":"[1,"}';
    expect(formatJson(source, 0)).toEqual({ status: "valid", formatted: source });
  });

  it("keeps lossless numbers and __proto__ keys", () => {
    expect(formatJson('{"n":12345678901234567890,"x":1.0}', 0)).toEqual({
      status: "valid",
      formatted: '{"n":12345678901234567890,"x":1.0}',
    });
    expect(formatJson('{"__proto__":"{\\"a\\":1}"}', 0)).toEqual({ status: "valid", formatted: '{"__proto__":{"a":1}}' });
  });
});
