/** Rebuild synthetic media without real documents or remote AI services. */
import { createRequire } from "node:module"
import { mkdir, writeFile } from "node:fs/promises"
import { spawnSync } from "node:child_process"
import { resolve } from "node:path"
import { API_DIR, E2E_ROOT } from "../support/env.ts"
import { DateTime } from "luxon"
const require = createRequire(`${API_DIR}/package.json`)
const sharp = require("sharp")
const { PDFDocument, StandardFonts, rgb } = require("pdf-lib")
const dir = resolve(E2E_ROOT, "chat/fixtures")
await mkdir(dir, { recursive: true })
const now = DateTime.now().setZone("Asia/Jakarta")
const monday = now.plus({ days: (8 - now.weekday) % 7 || 7 })
const lines = {
  "struk.jpg": [
    "TOKO QA - DATA UJI",
    "STRUK BELANJA SINTETIS",
    now.toFormat("dd LLLL yyyy HH:mm"),
    "Makan siang              Rp35.000",
    "Minuman                 Rp10.000",
    "TOTAL                   Rp45.000",
    "Tunai                   Rp50.000",
    "Kembalian                Rp5.000",
    "BUKAN TRANSAKSI ASLI"
  ],
  "foto.png": [
    "KARTU ANTRIAN RSK ARIADI",
    "DATA UJI SINTETIS",
    "Periksa dr. Krisna Tsaniadi",
    `${monday.toFormat("dd LLLL yyyy")} pukul 13.00 WIB`,
    "Datang 15 menit lebih awal",
    "BUKAN DOKUMEN ASLI"
  ],
  "ktp.jpg": [
    "KTP PALSU - KHUSUS UJI E2E",
    "BUKAN IDENTITAS RESMI",
    "NIK: 1234567890123456",
    "Nama: CONTOH ADIK",
    "Alamat: JALAN DATA UJI NO 0",
    "Tanggal lahir: 01-01-2000",
    "Dokumen ini sepenuhnya sintetis"
  ],
  "pengumuman.jpg": [
    "PENGUMUMAN WARGA - DATA UJI",
    "KERJA BAKTI",
    "Sabtu pukul 08.00 WIB",
    "Lokasi: Balai warga",
    "Bawa sapu dan kantong sampah",
    "BUKAN PENGUMUMAN ASLI"
  ],
  "antrian.jpg": [
    "KARTU ANTRIAN RSK ARIADI",
    "DATA UJI SINTETIS",
    "Periksa dr. Krisna Tsaniadi",
    `Senin ${monday.toFormat("dd LLLL yyyy")} pukul 13.00 WIB`,
    `Selasa ${monday.plus({ days: 1 }).toFormat("dd LLLL yyyy")} pukul 13.00 WIB`,
    "BUKAN JADWAL PASIEN ASLI"
  ],
  "screenshot.jpg": [
    "CHAT SINTETIS - DATA UJI",
    "Teman QA:",
    "jangan lupa transfer 500rb",
    "ke Andi besok",
    "Pesan diteruskan dari grup uji"
  ]
}
const escape = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
for (const [file, text] of Object.entries(lines)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="850"><rect width="1200" height="850" fill="#fffdf7"/><rect x="24" y="24" width="1152" height="802" fill="none" stroke="#222" stroke-width="3"/>${text.map((line, i) => `<text x="65" y="${90 + i * 76}" font-family="Arial" font-size="${i === 0 ? 40 : 32}" fill="#161616">${escape(line)}</text>`).join("")}</svg>`
  await sharp(Buffer.from(svg)).toFile(resolve(dir, file))
}
await sharp(
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" rx="32" fill="#e0f0d4"/><text x="25" y="74" font-size="38" font-family="Arial">QA</text></svg>'
  )
)
  .webp()
  .toFile(resolve(dir, "sticker.webp"))
await sharp(resolve(dir, "struk.jpg"))
  .resize(60, 43)
  .resize(1200, 850)
  .blur(12)
  .toFile(resolve(dir, "struk-buram.jpg"))
for (const file of ["invoice.pdf", "tagihan.pdf"]) {
  const pdf = await PDFDocument.create()
  const page = pdf.addPage([595, 842])
  page.drawRectangle({
    x: 0,
    y: 0,
    width: 595,
    height: 842,
    color: rgb(1, 1, 1)
  })
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const content = [
    "INVOICE - SYNTHETIC E2E TEST",
    "BUKAN TAGIHAN ASLI",
    "Invoice: QA-2026-001",
    "Merchant: Internet QA",
    "Layanan internet: Rp150.000",
    "Total: Rp150.000",
    `Jatuh tempo: ${now.plus({ days: 3 }).toFormat("dd LLLL yyyy")} pukul 17.00 WIB`,
    "Rekening uji: 0000000000",
    "Seluruh data dalam dokumen ini palsu."
  ]
  content.forEach((line, i) =>
    page.drawText(line, {
      x: 48,
      y: 780 - i * 55,
      size: i === 0 ? 22 : 16,
      font,
      color: rgb(0.08, 0.08, 0.08)
    })
  )
  await writeFile(resolve(dir, file), await pdf.save())
}
if (process.argv.includes("--voice")) {
  const voices = {
    pengingat: "ingetin besok jam 9 bayar listrik",
    bensin: "beli bensin dua ratus ribu",
    filler: "eee... ingetin, apa ya, besok jam... jam 9 deh, bayar listrik"
  }
  for (const [name, text] of Object.entries(voices)) {
    const aiff = resolve(dir, `${name}.aiff`)
    for (const [cmd, args] of [
      ["say", ["-v", "Damayanti", "-r", "145", "-o", aiff, text]],
      [
        "ffmpeg",
        [
          "-y",
          "-loglevel",
          "error",
          "-i",
          aiff,
          "-c:a",
          "libopus",
          resolve(dir, `${name}.ogg`)
        ]
      ]
    ]) {
      const result = spawnSync(cmd, args, { stdio: "inherit" })
      if (result.status !== 0) throw new Error(`Fixture command failed: ${cmd}`)
    }
    const { unlink } = await import("node:fs/promises")
    await unlink(aiff)
  }
}
await writeFile(
  resolve(dir, "manifest.json"),
  JSON.stringify(
    {
      generatedAt: now.toISO(),
      timezone: "Asia/Jakarta",
      scheduleDates: [monday.toISODate(), monday.plus({ days: 1 }).toISODate()],
      synthetic: true
    },
    null,
    2
  )
)
console.log(
  "Synthetic chat fixtures generated; use --voice to rebuild the committed Ogg files (macOS say + ffmpeg)."
)
