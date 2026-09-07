import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { AttachmentList } from "@/components/dashboard/attachment-list"
import { Localized } from "@/components/localized"
import { getQueryClient } from "@/lib/query/client"
import { attachmentsQuery } from "@/lib/query/options"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () => localizedAccountMetadata("File", "Files")

/**
 * F10 §5. Bukan pengelola berkas — daftar ini menampilkan apa yang Satsy
 * dengar dan baca dari tiap lampiran, termasuk yang gagal dibaca beserta
 * alasannya.
 */
export default async function Page() {
  const queryClient = getQueryClient()

  await queryClient.prefetchQuery(
    attachmentsQuery({ sort: "newest", limit: 30 })
  )

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">
          <Localized id="File" en="Files" />
        </h1>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          <Localized
            id="Semua yang pernah kamu kirim selain teks: voice note, foto, dokumen, dan tautan — lengkap dengan isi yang berhasil dibaca."
            en="Everything you have sent besides text: voice notes, photos, documents, and links — including any content Satsy could read."
          />
        </p>
      </header>

      <AttachmentList />
    </HydrationBoundary>
  )
}
