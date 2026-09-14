/**
 * Bentuk dokumen legal (kebijakan privasi, syarat & ketentuan). Isinya ditulis
 * sebagai data supaya dua bahasa selalu berjalan berdampingan per paragraf, dan
 * daftar isi tidak pernah tertinggal dari judul bagiannya.
 */

/** Pasangan teks: Bahasa Indonesia dulu, lalu Inggris. */
export type Copy = readonly [id: string, en: string]

export type LegalBlock =
  | { kind: "p"; text: Copy }
  | { kind: "ul"; items: readonly Copy[] }
  /** Kotak alamat kontak resmi, dirender dari `lib/legal/contact.ts`. */
  | { kind: "contact" }

export interface LegalSection {
  /** Dipakai sebagai anchor, jadi jangan diganti setelah terbit. */
  id: string
  title: Copy
  blocks: readonly LegalBlock[]
}

export interface LegalDocument {
  title: Copy
  intro: Copy
  /** Tanggal berlaku, format ISO `YYYY-MM-DD`. */
  effectiveDate: string
  /** Ringkasan bahasa manusia di atas dokumen. Tidak menggantikan isinya. */
  highlights: readonly Copy[]
  sections: readonly LegalSection[]
}
