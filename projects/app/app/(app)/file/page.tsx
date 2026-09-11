import { FileAccessView } from "@/components/dashboard/file-access-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () => localizedAccountMetadata("File", "Files")

/**
 * F10 §5. Manajer berkas: folder bawaan tempat Satsy menaruh kiriman baru,
 * plus folder buatan sendiri di dalamnya. Halaman ini adalah akarnya — semua
 * berkas akun, tanpa disaring folder.
 */
export default function Page() {
  return <FileAccessView />
}
