"use client"

import Link from "next/link"
import { LockKeyholeIcon, TriangleAlertIcon } from "lucide-react"

import { FileManager } from "@/components/dashboard/file-manager"
import { Localized } from "@/components/localized"
import { Button } from "@/components/ui/button"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { useSession } from "@/hooks/use-session"
import { useI18n } from "@/components/locale-provider"
import { formatDate } from "@/lib/format"
import { ROUTES } from "@/lib/routes"

export function FileAccessView() {
  const { user, isPending } = useSession()
  const { locale, t } = useI18n()

  if (isPending) return <Skeleton className="h-48 w-full rounded-xl" />

  if (user?.plan === "free" && !user.storagePurgeAt) {
    return (
      <Card>
        <CardContent className="flex flex-col items-start gap-4 py-10">
          <LockKeyholeIcon
            className="size-8 text-primary-text"
            aria-hidden="true"
          />
          <div className="flex flex-col gap-2">
            <h1 className="text-h2 text-foreground">
              <Localized
                id="Manajemen File ada di Pro"
                en="File management is on Pro"
              />
            </h1>
            <p className="max-w-[60ch] text-body text-muted-foreground">
              <Localized
                id="Upgrade ke Pro atau Max untuk mengirim, membaca, dan mengunduh file dari Satsy."
                en="Upgrade to Pro or Max to send, read, and download files with Satsy."
              />
            </p>
          </div>
          <Button
            nativeButton={false}
            render={<Link href={ROUTES.subscription} />}
          >
            <Localized id="Lihat paket" en="View plans" />
          </Button>
        </CardContent>
      </Card>
    )
  }

  const canUpload = !user?.storagePurgeAt

  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">
          <Localized id="File" en="Files" />
        </h1>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          <Localized
            id="Pengelolaan file yang kamu kirim lewat chat. Semua file tersimpan dengan rapi."
            en="Manage the files you have sent through chat. All files are neatly organized."
          />
        </p>
      </header>
      {user?.storagePurgeAt ? (
        <Alert variant="destructive">
          <TriangleAlertIcon />
          <AlertTitle>
            {t(
              "Masa tenggang penyimpanan aktif",
              "Storage grace period active"
            )}
          </AlertTitle>
          <AlertDescription>
            {t(
              `File lama masih bisa diunduh sampai ${formatDate(user.storagePurgeAt, user.timezone)}. Upload baru tidak tersedia di paket Free. Setelah tanggal tersebut, file dihapus permanen.`,
              `Existing files remain downloadable until ${formatDate(user.storagePurgeAt, user.timezone, locale)}. New uploads are unavailable on Free. After that date, the files are permanently deleted.`
            )}
          </AlertDescription>
        </Alert>
      ) : null}
      <FileManager canUpload={canUpload} />
    </>
  )
}
