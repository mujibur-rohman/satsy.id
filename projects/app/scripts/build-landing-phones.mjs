import path from "node:path"
import sharp from "sharp"

/**
 * Memotong mockup HP landing dari latarnya.
 *
 *   npm run assets:phones
 *
 * Mockup aslinya (public/landing/chat-*.png) berlatar krim opaque sekitar
 * #FEF8EF. Di landing yang berlatar putih ia tampak sebagai kotak krem, dan di
 * dark mode jadi kotak terang yang mencolok. Skrip ini membuang latar di luar
 * bingkai HP lalu memangkasnya, jadi HP bisa berdiri di atas latar apa pun.
 *
 * Sama seperti skrip maskot, latar dihapus dengan flood fill dari tepi. Bingkai
 * HP cokelat pekat dan tertutup, jadi isian berhenti tepat di bingkainya;
 * layar krem di dalamnya tidak ikut terhapus.
 */

const DIR = path.resolve(import.meta.dirname, "../public/landing")
const NAMES = ["files", "photos", "pdf", "downloader"]

/** Piksel lebih gelap dari ini dianggap bingkai dan menghentikan isian. */
const FRAME = 140

/** Rentang kecerahan untuk melunakkan tepi bingkai. */
const EDGE_LIGHT = 250
const EDGE_DARK = 60

async function cutout(name) {
  const input = path.join(DIR, `chat-${name}.png`)
  const { data, info } = await sharp(input)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const { width, height, channels } = info
  const size = width * height
  const light = (i) =>
    (data[i * channels] + data[i * channels + 1] + data[i * channels + 2]) / 3

  const outside = new Uint8Array(size)
  const queue = new Int32Array(size)
  let head = 0
  let tail = 0

  const flood = (i) => {
    if (!outside[i] && light(i) >= FRAME) {
      outside[i] = 1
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

  while (head < tail) {
    const i = queue[head++]
    const x = i % width
    const y = (i / width) | 0

    if (x > 0) flood(i - 1)
    if (x < width - 1) flood(i + 1)
    if (y > 0) flood(i - width)
    if (y < height - 1) flood(i + width)
  }

  const out = Buffer.alloc(size * 4)

  for (let i = 0; i < size; i++) {
    const x = i % width
    const y = (i / width) | 0
    const touchesOutside =
      (x > 0 && outside[i - 1]) ||
      (x < width - 1 && outside[i + 1]) ||
      (y > 0 && outside[i - width]) ||
      (y < height - 1 && outside[i + width])
    const edge = (EDGE_LIGHT - light(i)) / (EDGE_LIGHT - EDGE_DARK)

    out[i * 4] = data[i * channels]
    out[i * 4 + 1] = data[i * channels + 1]
    out[i * 4 + 2] = data[i * channels + 2]
    out[i * 4 + 3] = outside[i]
      ? 0
      : touchesOutside
        ? Math.round(Math.min(1, Math.max(0, edge)) * 255)
        : 255
  }

  const output = path.join(DIR, `phone-${name}.webp`)
  const result = await sharp(out, { raw: { width, height, channels: 4 } })
    .trim()
    .webp({ quality: 88, alphaQuality: 100 })
    .toFile(output)

  console.log(
    `phone-${name}.webp`.padEnd(22) +
      `${result.width}×${result.height}  ${(result.size / 1024).toFixed(0)} KB`
  )
}

for (const name of NAMES) {
  await cutout(name)
}
