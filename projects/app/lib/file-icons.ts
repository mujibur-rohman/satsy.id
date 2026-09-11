import {
  FileArchiveIcon,
  FileAudioIcon,
  FileCodeIcon,
  FileIcon,
  FileImageIcon,
  FileJsonIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FileTypeIcon,
  FileVideoIcon,
  LinkIcon,
  PresentationIcon,
} from "lucide-react"

import type { Attachment } from "@/lib/api/types"

/**
 * Ikon dipilih lewat kunci, bukan dikembalikan sebagai komponen — fungsi yang
 * mengembalikan komponen terbaca React sebagai komponen baru di tiap render,
 * yang membuang state anaknya.
 *
 * Jenisnya dibedakan bentuk, bukan warna: memberi tiap jenis warnanya sendiri
 * berarti memakai warna di luar palet, atau memakai warna status untuk hal
 * yang bukan status — merah pada PDF membaca sebagai peringatan.
 */
export type FileIconKey =
  | "pdf"
  | "doc"
  | "sheet"
  | "slides"
  | "archive"
  | "code"
  | "json"
  | "text"
  | "image"
  | "audio"
  | "video"
  | "link"
  | "plain"

export const FILE_ICONS: Record<FileIconKey, typeof FileIcon> = {
  pdf: FileTextIcon,
  doc: FileTypeIcon,
  sheet: FileSpreadsheetIcon,
  slides: PresentationIcon,
  archive: FileArchiveIcon,
  code: FileCodeIcon,
  json: FileJsonIcon,
  text: FileTextIcon,
  image: FileImageIcon,
  audio: FileAudioIcon,
  video: FileVideoIcon,
  link: LinkIcon,
  plain: FileIcon,
}

const BY_EXTENSION: Record<string, FileIconKey> = {
  pdf: "pdf",

  doc: "doc",
  docx: "doc",
  odt: "doc",
  rtf: "doc",
  pages: "doc",

  xls: "sheet",
  xlsx: "sheet",
  ods: "sheet",
  csv: "sheet",
  tsv: "sheet",
  numbers: "sheet",

  ppt: "slides",
  pptx: "slides",
  odp: "slides",
  key: "slides",

  zip: "archive",
  rar: "archive",
  "7z": "archive",
  tar: "archive",
  gz: "archive",

  json: "json",
  js: "code",
  mjs: "code",
  ts: "code",
  tsx: "code",
  jsx: "code",
  py: "code",
  go: "code",
  rs: "code",
  java: "code",
  php: "code",
  rb: "code",
  sh: "code",
  sql: "code",
  html: "code",
  css: "code",
  xml: "code",
  yml: "code",
  yaml: "code",

  txt: "text",
  md: "text",
  log: "text",
}

const BY_MIME_PREFIX: [string, FileIconKey][] = [
  ["image/", "image"],
  ["audio/", "audio"],
  ["video/", "video"],
  ["text/", "text"],
]

export function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf(".")

  return dot > 0 ? filename.slice(dot + 1).toLowerCase() : ""
}

/**
 * Ekstensi lebih dulu, MIME sesudahnya.
 *
 * Berkas yang datang dari chat sering tiba sebagai `application/octet-stream`,
 * jadi nama berkasnya yang tahu ia sebenarnya PDF — sementara tangkapan layar
 * kadang tiba tanpa ekstensi sama sekali, dan di situ MIME yang menolong.
 */
export function iconKeyFor(
  file: Pick<Attachment, "filename" | "mimeType" | "kind">
): FileIconKey {
  if (file.kind === "link") return "link"

  const byExtension = BY_EXTENSION[extensionOf(file.filename)]

  if (byExtension) return byExtension

  for (const [prefix, key] of BY_MIME_PREFIX) {
    if (file.mimeType.startsWith(prefix)) return key
  }

  return "plain"
}

/** Berkas yang pratinjaunya layak diambil: gambar yang bytes-nya memang ada. */
export function hasPreview(
  file: Pick<Attachment, "mimeType" | "downloadable">
): boolean {
  return file.downloadable && file.mimeType.startsWith("image/")
}
