import { FileAccessView } from "@/components/dashboard/file-access-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () =>
  localizedAccountMetadata("Sampah", "Trash")

/**
 * Sampah. Segmen statis, jadi ia menang atas `[folderId]` — dan id folder
 * selalu uuid, jadi keduanya tidak mungkin bertabrakan.
 */
export default function Page() {
  return <FileAccessView />
}
