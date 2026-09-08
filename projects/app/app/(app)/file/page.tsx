import { FileAccessView } from "@/components/dashboard/file-access-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () => localizedAccountMetadata("File", "Files")

/**
 * F10 §5. Bukan pengelola berkas — daftar ini menampilkan apa yang Satsy
 * dengar dan baca dari tiap lampiran, termasuk yang gagal dibaca beserta
 * alasannya.
 */
export default function Page() {
  return <FileAccessView />
}
