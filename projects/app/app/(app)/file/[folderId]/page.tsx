import { FileAccessView } from "@/components/dashboard/file-access-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () => localizedAccountMetadata("File", "Files")

/**
 * Satu folder. Idnya dibaca dari rute lewat `useParams` di dalam manajernya,
 * bukan diteruskan sebagai prop: dengan begitu tombol kembali peramban,
 * tautan yang dibagikan, dan muat ulang halaman semuanya mendarat di folder
 * yang sama.
 */
export default function Page() {
  return <FileAccessView />
}
