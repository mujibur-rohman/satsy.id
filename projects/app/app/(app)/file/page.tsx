import type { Metadata } from "next"
import { HydrationBoundary, dehydrate } from "@tanstack/react-query"

import { AttachmentList } from "@/components/dashboard/attachment-list"
import { getQueryClient } from "@/lib/query/client"
import { attachmentsQuery } from "@/lib/query/options"

export const metadata: Metadata = {
  title: "File",
}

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
        <h1 className="text-h1 text-foreground">File</h1>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          Semua yang pernah kamu kirim selain teks: voice note, foto, dokumen,
          dan tautan — lengkap dengan isi yang berhasil dibaca.
        </p>
      </header>

      <AttachmentList />
    </HydrationBoundary>
  )
}
