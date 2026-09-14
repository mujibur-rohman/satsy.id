import Image from "next/image"

import { cn } from "@/lib/utils"

/**
 * Satsy si tupai — aset merek paling berharga di produk ini.
 *
 * Aturan yang dijaga komponen ini (CLAUDE.md §Maskot):
 * - Ukuran minimal 64px; di bawah itu detailnya hilang.
 * - Wajib punya `alt` deskriptif, atau `aria-hidden` kalau murni dekoratif.
 * - Warnanya tidak pernah diubah, tidak diputar, dan tidak dimiringkan.
 *
 * Maksimal satu maskot per layar, dan jangan dipakai di layar padat data,
 * tabel, atau pengaturan.
 */

const POSES = {
  waving: {
    src: "/mascot/product.png",
    alt: "Satsy si tupai melambai",
    width: 482,
    height: 512,
  },
  reminder: {
    src: "/mascot/clock.png",
    alt: "Satsy memeluk jam weker",
    width: 402,
    height: 512,
  },
  celebrating: {
    src: "/mascot/happy.png",
    alt: "Satsy melompat kegirangan",
    width: 474,
    height: 512,
  },
  confused: {
    src: "/mascot/not-found.png",
    alt: "Satsy kebingungan mencari sesuatu",
    width: 455,
    height: 512,
  },
  sleeping: {
    src: "/mascot/empty.png",
    alt: "Satsy tidur meringkuk",
    width: 477,
    height: 512,
  },
  chatting: {
    src: "/mascot/chat.png",
    alt: "Satsy mengetik di ponsel",
    width: 512,
    height: 467,
  },
  documents: {
    src: "/mascot/document.png",
    alt: "Satsy memeluk setumpuk dokumen",
    width: 449,
    height: 512,
  },
  running: {
    src: "/mascot/run.png",
    alt: "Satsy berlari",
    width: 512,
    height: 405,
  },
  searching: {
    src: "/mascot/extra/searching.webp",
    alt: "Satsy memegang kaca pembesar dan map",
    width: 1217,
    height: 1293,
  },
  photos: {
    src: "/mascot/extra/photos.webp",
    alt: "Satsy memamerkan dua lembar foto",
    width: 1217,
    height: 1293,
  },
  pdf: {
    src: "/mascot/extra/pdf.webp",
    alt: "Satsy memegang tumpukan dokumen yang dijepit",
    width: 1217,
    height: 1293,
  },
  downloading: {
    src: "/mascot/extra/downloading.webp",
    alt: "Satsy menunjuk ponsel yang sedang mengunduh",
    width: 1254,
    height: 1254,
  },
  security: {
    src: "/mascot/extra/security.webp",
    alt: "Satsy memeluk perisai bertanda centang",
    width: 1254,
    height: 1254,
  },
  help: {
    src: "/mascot/extra/help.webp",
    alt: "Satsy mengangkat jari sambil menjelaskan",
    width: 1254,
    height: 1254,
  },
} as const

export type MascotPose = keyof typeof POSES

const MIN_SIZE = 64

export function Mascot({
  pose,
  size = 160,
  alt,
  decorative = false,
  priority = false,
  className,
}: {
  pose: MascotPose
  /** Sisi terpanjang dalam piksel. Di bawah 64px pakai logo mark saja. */
  size?: number
  /** Menimpa alt bawaan kalau konteksnya menuntut kalimat lain. */
  alt?: string
  /** Murni hiasan — teks di sekitarnya sudah menyampaikan maksudnya. */
  decorative?: boolean
  priority?: boolean
  className?: string
}) {
  const pose_ = POSES[pose]
  const longest = Math.max(pose_.width, pose_.height)
  const scale = Math.max(size, MIN_SIZE) / longest

  return (
    <Image
      src={pose_.src}
      alt={decorative ? "" : (alt ?? pose_.alt)}
      aria-hidden={decorative || undefined}
      width={Math.round(pose_.width * scale)}
      height={Math.round(pose_.height * scale)}
      priority={priority}
      className={cn("select-none", className)}
    />
  )
}
