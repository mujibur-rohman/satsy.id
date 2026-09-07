import type { Metadata } from "next"

import { DataPrivacyView } from "@/components/dashboard/data-privacy-view"

export const metadata: Metadata = { title: "Data & Privasi" }

export default function Page() {
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">Data & Privasi</h1>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          Unduh salinan data, lihat layanan yang memprosesnya, atau hapus akun.
        </p>
      </header>
      <DataPrivacyView />
    </>
  )
}
