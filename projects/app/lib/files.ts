import {
  FileTextIcon,
  FolderIcon,
  ImageIcon,
  LinkIcon,
  MicIcon,
  WalletCardsIcon,
} from "lucide-react"

import type { Attachment, AttachmentKind, Folder } from "@/lib/api/types"

export type FileViewMode = "list" | "grid"

export const KIND_ICONS: Record<AttachmentKind, typeof MicIcon> = {
  audio: MicIcon,
  image: ImageIcon,
  document: FileTextIcon,
  link: LinkIcon,
}

/**
 * Folder bawaan dipakai ikon tujuannya, bukan ikon folder umum.
 *
 * Yang membedakannya dari folder buatan sendiri bukan labelnya, tapi
 * bahwa Satsy yang mengisinya — dan ikon jenis adalah cara tercepat mata
 * membaca itu tanpa harus ada tulisan tambahan.
 *
 * Petanya dipisah dari kuncinya supaya pemakainya menulis pencarian tabel,
 * bukan pemanggilan fungsi yang mengembalikan komponen — React menganggap
 * yang kedua sebagai komponen baru di tiap render.
 */
export const FOLDER_ICONS = {
  ...KIND_ICONS,
  finance: WalletCardsIcon,
  plain: FolderIcon,
}

export function folderIconKey(
  folder: Pick<Folder, "systemKind">
): keyof typeof FOLDER_ICONS {
  const key = folder.systemKind ?? "plain"

  return key in FOLDER_ICONS ? key : "plain"
}

/** Keep built-in names localized even for folders created before the rename. */
export function folderName(
  folder: Pick<Folder, "name" | "systemKind">,
  locale: string
): string {
  if (!folder.systemKind) return folder.name

  const names = {
    audio: ["Suara", "Audio"],
    image: ["Foto", "Photos"],
    document: ["Dokumen", "Documents"],
    link: ["Tautan", "Links"],
    finance: ["Keuangan", "Finance"],
  } as const
  return names[folder.systemKind]?.[locale === "en-US" ? 1 : 0] ?? folder.name
}

export function kindLabel(kind: AttachmentKind, locale: string): string {
  const english = locale === "en-US"

  switch (kind) {
    case "audio":
      return "Voice note"
    case "image":
      return english ? "Photo" : "Foto"
    case "document":
      return english ? "Document" : "Dokumen"
    default:
      return english ? "Link" : "Tautan"
  }
}

export function childrenOf(folders: Folder[], parentId: string | null) {
  return folders
    .filter((folder) => folder.parentId === parentId)
    .sort(bySystemThenName)
}

/**
 * Folder bawaan selalu di depan dan selalu dalam urutan yang sama, apa pun
 * namanya. Urutan yang berpindah setiap kali bahasa berganti membuat orang
 * kehilangan hafalan letak, yang justru satu-satunya keuntungan folder tetap.
 */
const SYSTEM_ORDER = [
  "finance",
  "audio",
  "image",
  "document",
  "link",
]

function bySystemThenName(a: Folder, b: Folder): number {
  if (a.systemKind && b.systemKind) {
    return (
      SYSTEM_ORDER.indexOf(a.systemKind) - SYSTEM_ORDER.indexOf(b.systemKind)
    )
  }
  if (a.systemKind) return -1
  if (b.systemKind) return 1

  return a.name.localeCompare(b.name)
}

/** Jalur dari paling atas sampai folder ini, folder ini paling belakang. */
export function pathTo(folders: Folder[], id: string | null): Folder[] {
  const byId = new Map(folders.map((folder) => [folder.id, folder]))
  const path: Folder[] = []
  let cursor = id ? byId.get(id) : undefined

  while (cursor) {
    path.unshift(cursor)
    cursor = cursor.parentId ? byId.get(cursor.parentId) : undefined
  }

  return path
}

/** Folder tidak bisa dipindah ke dalam dirinya sendiri atau turunannya. */
export function descendantIds(folders: Folder[], id: string): Set<string> {
  const found = new Set<string>()
  const walk = (parentId: string) => {
    for (const folder of folders) {
      if (folder.parentId === parentId && !found.has(folder.id)) {
        found.add(folder.id)
        walk(folder.id)
      }
    }
  }

  walk(id)

  return found
}

/** Berkas yang isinya gagal dibaca — bukan sekadar berkas yang tidak dibaca. */
export function wasRefused(attachment: Attachment): boolean {
  return attachment.extractionError !== null
}

/**
 * Pencocokan pencarian di sisi klien, untuk nama folder.
 *
 * Nama berkas dicari di basis data karena isinya ikut dicari; folder tidak
 * punya isi, dan seluruh pohonnya sudah ada di memori — mengirimnya ke server
 * cuma menambah satu permintaan untuk menyaring daftar yang sudah dipegang.
 */
export function matchesSearch(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase())
}
