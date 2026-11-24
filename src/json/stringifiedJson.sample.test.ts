import { expect, it } from "vitest";
import { formatJson } from "./formatJson";

const RAW =
  "{\\\"cetakan\\\":[\\\"summary_prescreening.pdf\\\"],\\\"prakarsa\\\":[\\\"ktp_pasangan.jpg\\\",\\\"ktp_debitur.pdf\\\",\\\"ktp_debitur.jpg\\\",\\\"ktp_pasangan.pdf\\\"],\\\"dokumentasi\\\":{\\\"dokumentasi_kredit_debitur\\\":[\\\"swafoto_pasangan.jpg\\\",\\\"kartu_keluarga.jpg\\\",\\\"npwp.jpg\\\",\\\"surat_keterangan_kerja.jpg\\\",\\\"sk_pengangkatan_terakhir.jpg\\\",\\\"sk_pengangkatan_pertama.jpg\\\",\\\"surat_kuasa_potong_gaji.jpg\\\",\\\"surat_pernyataan_bendahara.jpg\\\",\\\"surat_ok_lainnya.jpg\\\",\\\"ok_mantaff_lainnya.jpg\\\",\\\"swafoto_debitur.pdf\\\",\\\"swafoto_debitur.jpg\\\",\\\"surat_pernyataan_bendahara.pdf\\\",\\\"npwp.pdf\\\",\\\"kartu_keluarga.pdf\\\",\\\"swafoto_pasangan.pdf\\\",\\\"sk_pengangkatan_pertama.pdf\\\",\\\"surat_kuasa_potong_gaji.pdf\\\"]},\\\"prescreening\\\":[\\\"prescreening_slik_MKCOBA2105253.pdf\\\"]}";

it("formats the real stringified payload, quoted or bare", () => {
  for (const input of [`"${RAW}"`, RAW]) {
    const result = formatJson(input);
    expect(result.status).toBe("valid");
    const parsed = JSON.parse((result as { formatted: string }).formatted);
    expect(Object.keys(parsed)).toEqual(["cetakan", "prakarsa", "dokumentasi", "prescreening"]);
    expect(parsed.dokumentasi.dokumentasi_kredit_debitur).toHaveLength(18);
    expect((result as { formatted: string }).formatted).toContain('\n  "cetakan": [\n    "summary_prescreening.pdf"\n  ],');
  }
});
