import { notFound } from "next/navigation"

import { SharedFileCard } from "@/components/dashboard/shared-file-card"
import { attachmentsApi } from "@/lib/api/attachments"
import { translate } from "@/lib/i18n"
import { requestLocale } from "@/lib/i18n-server"

/**
 * Halaman tautan berbagi (F10 §5).
 *
 * Terbuka tanpa sesi: yang pegang tautannya, itu izinnya. Karena itu isinya
 * dibatasi pada nama, jenis, dan ukuran — cukup untuk tahu ini file yang benar
 * sebelum mengunduhnya, dan tidak menyebut siapa pemiliknya.
 */
export const dynamic = "force-dynamic"

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const locale = await requestLocale()
  const file = await attachmentsApi.shared(token).catch(() => null)

  return {
    title: file?.filename ?? translate(locale, "File dibagikan", "Shared file"),
    // Tautan privat tidak pantas muncul di hasil pencarian siapa pun.
    robots: { index: false, follow: false },
  }
}

export default async function Page({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const file = await attachmentsApi.shared(token).catch(() => null)

  if (!file) notFound()

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-6 px-4 py-12">
      <SharedFileCard file={file} token={token} />
    </main>
  )
}
