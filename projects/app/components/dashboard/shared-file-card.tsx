"use client"

import { useState } from "react"
import Link from "@/components/app-link"
import { DownloadIcon } from "lucide-react"
import { toast } from "@/components/mantine/notifications"

import { useI18n } from "@/components/locale-provider"
import { Mascot } from "@/components/mascot"
import { Button, Card, CardContent } from "@/components/mantine/primitives"
import { attachmentsApi } from "@/lib/api/attachments"
import { messageForUser } from "@/lib/api/error"
import type { SharedFile } from "@/lib/api/types"
import { FILE_ICONS, iconKeyFor } from "@/lib/file-icons"
import { kindLabel } from "@/lib/files"
import { formatBytes, formatDate } from "@/lib/format"
import { ROUTES } from "@/lib/routes"

export function SharedFileCard({
  file,
  token,
}: {
  file: SharedFile
  token: string
}) {
  const { locale, t } = useI18n()
  const [busy, setBusy] = useState(false)
  const Icon = FILE_ICONS[iconKeyFor(file)]

  /**
   * Tautan unduhnya diminta saat diklik, bukan saat halaman dibuka: umurnya
   * lima menit, dan tab yang dibiarkan terbuka setengah jam akan menghasilkan
   * tombol yang mati tanpa alasan yang kelihatan.
   */
  async function download() {
    setBusy(true)

    try {
      const { url } = await attachmentsApi.sharedUrl(token)

      window.location.href = url
    } catch (error) {
      toast.error(messageForUser(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-6 py-8">
        <div className="flex w-full items-start gap-4">
          <span
            className="flex size-12 shrink-0 items-center justify-center rounded-full bg-secondary text-primary-text"
            aria-hidden="true"
          >
            <Icon className="size-6" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="text-h2 text-pretty text-foreground">
              {file.filename}
            </h1>
            <p className="text-caption text-muted-foreground">
              {[
                kindLabel(file.kind, locale),
                file.sizeBytes ? formatBytes(file.sizeBytes) : null,
                t(
                  `dibagikan ${formatDate(file.sharedAt, undefined, locale)}`,
                  `shared ${formatDate(file.sharedAt, undefined, locale)}`
                ),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>

        <Button
          onClick={download}
          loading={busy}
          leftIcon={<DownloadIcon className="size-4" />}
        >
          {t("Unduh file", "Download file")}
        </Button>

        <div className="flex w-full items-center gap-3 border-t border-border pt-6">
          <Mascot
            pose="documents"
            size={64}
            decorative
            className="h-12 w-auto"
          />
          <p className="text-caption text-pretty text-muted-foreground">
            {t("Dibagikan lewat ", "Shared with ")}
            <Link
              href={ROUTES.landing}
              className="text-primary-text underline underline-offset-4"
            >
              Satsy
            </Link>
            {t(
              " — asisten pribadi yang menyimpan dan membacakan filemu di chat.",
              " — the personal assistant that keeps and reads your files in chat."
            )}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
