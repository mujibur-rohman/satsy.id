/**
 * Alasan penolakan disimpan sebagai kode di API; kalimatnya hidup di sini.
 *
 * Kode yang tidak dikenal sengaja tidak punya kalimat sendiri — pemanggilnya
 * jatuh ke kalimat umum, supaya kode baru di API tidak pernah muncul mentah
 * di layar orang.
 */
export const REFUSAL_REASONS: Record<
  "id-ID" | "en-US",
  Record<string, string>
> = {
  "id-ID": {
    too_long: "Kepanjangan buat dibaca",
    too_large: "Ukurannya kegedean",
    energy: "Energy bulan itu sudah habis",
    quota: "Kuota bulan itu sudah habis",
    plan: "Paket waktu itu belum bisa nerima file",
    storage_full: "Penyimpanan lagi penuh",
    unsupported: "Formatnya belum bisa dibaca",
    unavailable: "Layanan bacanya lagi mati",
    empty: "Nggak ada yang kebaca di dalamnya",
  },
  "en-US": {
    too_long: "Too long to read",
    too_large: "The file is too large",
    energy: "That month’s energy was used up",
    quota: "That month’s quota was exhausted",
    plan: "The plan at the time could not take files",
    storage_full: "Storage was full",
    unsupported: "This format is not supported",
    unavailable: "The reading service was unavailable",
    empty: "No readable content was found",
  },
}
