import { mkdirSync, readdirSync } from "node:fs"
import path from "node:path"
import sharp from "sharp"

/**
 * Menyiapkan aset maskot dari /assets untuk dipakai web.
 *
 *   npm run assets:mascot
 *
 * Aset aslinya berlatar krim opaque (#FEFCF4) berukuran ~1254px dan ~1 MB per
 * berkas. Latar itu bukan krim brand (#FFF6EC), jadi di light mode ia tampak
 * sebagai kotak yang warnanya meleset sedikit, dan di dark mode jadi kotak
 * terang yang mencolok. Skrip ini membuatnya transparan lalu mengecilkannya.
 *
 * Latar dihapus dengan flood fill dari tepi, bukan ambang warna global: perut,
 * telinga, pipi, gelembung bicara, dan kertas dokumen juga berwarna krim, dan
 * ambang global akan melubangi semuanya. Karena garis luar maskot cokelat
 * pekat dan tertutup, isian dari tepi berhenti tepat di siluetnya.
 */

const SRC = path.resolve(import.meta.dirname, "../../../assets")
const OUT = path.resolve(import.meta.dirname, "../public/mascot")

/** Lembar referensi karakter, bukan aset produk. */
const SKIP = new Set(["character-set.png", "icon.png"])

/** Selisih maksimum per kanal terhadap warna latar. */
const TOLERANCE = 16

/** Ambang kedua, melunakkan tepi supaya tidak ada garis krim yang tersisa. */
const FEATHER = 26

/** Sisi terpanjang hasil akhir. Dipakai paling besar 168px, jadi ini sudah 3×. */
const MAX_SIZE = 512

async function cutout(file) {
  const input = path.join(SRC, file)
  const { width, height } = await sharp(input).metadata()
  const raw = await sharp(input).ensureAlpha().raw().toBuffer()

  // Warna latar dari median piksel tepi, bukan satu sudut: hasil render aslinya
  // ber-noise ringan, dan satu sudut bisa meleset beberapa poin.
  const edge = []

  for (let x = 0; x < width; x += 7) {
    edge.push(pixel(raw, width, x, 0), pixel(raw, width, x, height - 1))
  }
  for (let y = 0; y < height; y += 7) {
    edge.push(pixel(raw, width, 0, y), pixel(raw, width, width - 1, y))
  }

  const bg = [0, 1, 2].map((channel) =>
    median(edge.map((p) => p[channel]))
  )

  const isBackground = new Uint8Array(width * height)
  const queue = new Int32Array(width * height)
  let head = 0
  let tail = 0

  const flood = (i) => {
    if (!isBackground[i] && distance(raw, i, bg) <= TOLERANCE) {
      isBackground[i] = 1
      queue[tail++] = i
    }
  }

  for (let x = 0; x < width; x++) {
    flood(x)
    flood((height - 1) * width + x)
  }
  for (let y = 0; y < height; y++) {
    flood(y * width)
    flood(y * width + width - 1)
  }

  walk(queue, () => head < tail, () => queue[head++], width, height, flood)

  // Lintasan kedua: bayangan tanah berupa elips krim yang digelapkan (#F3E7D5)
  // lolos dari ambang pertama, dan di dark mode ia jadi bercak menyala. Isian
  // dilanjutkan hanya ke piksel terang yang nyaris tak berwarna — konfeti dan
  // aksen kuning saturasinya di atas 150, jadi keduanya tetap aman. Menyebar
  // dari area latar saja, jadi bagian yang tertutup garis tidak bisa tersentuh.
  const isSoftShadow = (i) => {
    const r = raw[i * 4]
    const g = raw[i * 4 + 1]
    const b = raw[i * 4 + 2]
    const min = Math.min(r, g, b)

    return min >= 200 && Math.max(r, g, b) - min <= 40
  }

  head = 0
  tail = 0

  for (let i = 0; i < width * height; i++) {
    if (isBackground[i]) {
      queue[tail++] = i
    }
  }

  walk(queue, () => head < tail, () => queue[head++], width, height, (i) => {
    if (!isBackground[i] && isSoftShadow(i)) {
      isBackground[i] = 1
      queue[tail++] = i
    }
  })

  const out = Buffer.from(raw)
  let cleared = 0

  for (let i = 0; i < width * height; i++) {
    if (isBackground[i]) {
      out[i * 4 + 3] = 0
      cleared++

      continue
    }

    const x = i % width
    const y = (i / width) | 0
    const touchesBackground =
      (x > 0 && isBackground[i - 1]) ||
      (x < width - 1 && isBackground[i + 1]) ||
      (y > 0 && isBackground[i - width]) ||
      (y < height - 1 && isBackground[i + width])

    if (!touchesBackground) {
      continue
    }

    const d = distance(raw, i, bg)

    if (d < FEATHER) {
      out[i * 4 + 3] = Math.round((d / FEATHER) * 255)
    }
  }

  return {
    buffer: out,
    width,
    height,
    background: toHex(bg),
    clearedPct: ((cleared / (width * height)) * 100).toFixed(1),
  }
}

/** BFS 4-arah dipakai dua kali dengan syarat yang berbeda. */
function walk(queue, hasMore, next, width, height, visit) {
  while (hasMore()) {
    const i = next()
    const x = i % width
    const y = (i / width) | 0

    if (x > 0) visit(i - 1)
    if (x < width - 1) visit(i + 1)
    if (y > 0) visit(i - width)
    if (y < height - 1) visit(i + width)
  }
}

const pixel = (raw, w, x, y) => {
  const i = (y * w + x) * 4

  return [raw[i], raw[i + 1], raw[i + 2]]
}

const distance = (raw, i, bg) =>
  Math.max(
    Math.abs(raw[i * 4] - bg[0]),
    Math.abs(raw[i * 4 + 1] - bg[1]),
    Math.abs(raw[i * 4 + 2] - bg[2])
  )

const median = (values) =>
  values.slice().sort((a, b) => a - b)[values.length >> 1]

const toHex = (rgb) =>
  "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("")

async function buildIcons() {
  const source = path.join(SRC, "icon.png")

  // Favicon transparan, supaya tab terang dan gelap sama-sama benar.
  await sharp(source)
    .trim()
    .resize(256, 256, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9 })
    .toFile(path.resolve(import.meta.dirname, "../app/icon.png"))

  // iOS tidak menghormati transparansi dan menempelkan ikon di atas hitam,
  // jadi latarnya diisi krim brand. Diberi ruang tepi karena sudutnya dipangkas
  // jadi rounded rect.
  const head = await sharp(source).trim().resize(148, 148, { fit: "inside" }).toBuffer()

  await sharp({
    create: { width: 180, height: 180, channels: 4, background: "#fff6ec" },
  })
    .composite([{ input: head, gravity: "center" }])
    .png({ compressionLevel: 9 })
    .toFile(path.resolve(import.meta.dirname, "../app/apple-icon.png"))

  console.log("app/icon.png 256×256 + app/apple-icon.png 180×180")
}

mkdirSync(OUT, { recursive: true })

for (const file of readdirSync(SRC).filter(
  (f) => f.endsWith(".png") && !SKIP.has(f)
)) {
  const { buffer, width, height, background, clearedPct } = await cutout(file)
  const info = await sharp(buffer, { raw: { width, height, channels: 4 } })
    .trim() // buang ruang kosong supaya maskot mengisi bingkainya
    .resize(MAX_SIZE, MAX_SIZE, { fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 9, palette: true })
    .toFile(path.join(OUT, file))

  console.log(
    `${file.padEnd(16)} latar ${background}  dihapus ${clearedPct.padStart(5)}%` +
      `  ->  ${info.width}×${info.height}  ${(info.size / 1024).toFixed(0)} KB`
  )
}

await buildIcons()
