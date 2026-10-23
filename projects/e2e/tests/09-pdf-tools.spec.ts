import { obsolete } from "../support/fixtures.ts"

/**
 * Sheet "09 PDF Tools". The page is switched off (app/(app)/pdf-tools/page.tsx
 * calls notFound() since commit 882d62b), so every case is reported as
 * outdated. When the page comes back, replace these with real tests; the
 * smoke suite will flag it because it expects a 404 there today.
 */

const REASON = "Halaman /pdf-tools sedang dimatikan (notFound sejak 882d62b)."

obsolete("PDF-001", "Eksekusi sukses via chat dan riwayat", REASON)
obsolete("PDF-002", "Eksekusi sukses via chat dan riwayat", REASON)
obsolete("PDF-003", "Eksekusi sukses via chat dan riwayat", REASON)
obsolete("PDF-004", "Eksekusi sukses via chat dan riwayat", REASON)
obsolete("PDF-005", "Eksekusi sukses via chat dan riwayat", REASON)
obsolete("PDF-006", "Eksekusi sukses via chat dan riwayat", REASON)
obsolete("PDF-007", "Eksekusi sukses via chat dan riwayat", REASON)
obsolete("PDF-008", "Eksekusi sukses via chat dan riwayat", REASON)
obsolete("PDF-009", "Eksekusi sukses via chat dan riwayat", REASON)
obsolete("PDF-010", "Eksekusi sukses via chat dan riwayat", REASON)
obsolete("PDF-011", "Eksekusi sukses via chat dan riwayat", REASON)
obsolete("PDF-012", "Eksekusi sukses via chat dan riwayat", REASON)
obsolete("PDF-013", "Katalog capability", REASON)
obsolete("PDF-014", "Parameter wajib hilang", REASON)
obsolete("PDF-015", "Halaman/range invalid", REASON)
obsolete("PDF-016", "Operasi di luar katalog", REASON)
obsolete("PDF-017", "Tipe input salah", REASON)
obsolete("PDF-018", "Storage tidak cukup", REASON)
obsolete("PDF-019", "Job engine gagal", REASON)
obsolete("PDF-020", "Download hasil", REASON)
