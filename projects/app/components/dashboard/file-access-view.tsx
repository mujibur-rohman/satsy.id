"use client"

import { TriangleAlertIcon } from "lucide-react"

import { FileManager } from "@/components/dashboard/file-manager"
import { Localized } from "@/components/localized"
import {
  CompoundAlert,
  CompoundAlertDescription,
  CompoundAlertTitle,
} from "@/components/ui/compound-alert"
import { Skeleton } from "@/components/ui/skeleton"
import { useSession } from "@/hooks/use-session"
import { useI18n } from "@/components/locale-provider"
import { formatDate } from "@/lib/format"

export function FileAccessView() {
  const { user, isPending } = useSession()
  const { locale, t } = useI18n()

  if (isPending) {
    return (
      <div
        className="flex w-full max-w-[1400px] min-w-0 flex-col gap-6 self-center sm:gap-8"
        aria-label={t("Memuat pengelolaan file", "Loading file management")}
        aria-busy="true"
      >
        <div className="flex flex-col gap-3">
          <Skeleton className="h-9 w-32 rounded-lg" />
          <Skeleton className="h-5 w-full max-w-xl rounded-lg" />
        </div>
        <Skeleton className="h-48 w-full rounded-xl sm:h-56" />
      </div>
    )
  }

  return (
    <section className="flex w-full max-w-[1400px] min-w-0 flex-col gap-6 self-center sm:gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-h2 text-foreground sm:text-h1">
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
        <CompoundAlert variant="destructive" className="px-3 py-3 sm:px-4">
          <TriangleAlertIcon />
          <div>
            <CompoundAlertTitle>
              {t(
                "File-mu melebihi 50 MB paket Gratis",
                "Your files are over Free's 50 MB"
              )}
            </CompoundAlertTitle>
            <CompoundAlertDescription>
              {t(
                `Pada ${formatDate(user.storagePurgeAt, user.timezone)}, file paling lama dihapus permanen sampai sisanya muat. Hapus file yang nggak kepakai, atau upgrade paket untuk menyimpan semuanya.`,
                `On ${formatDate(user.storagePurgeAt, user.timezone, locale)}, your oldest files are permanently deleted until the rest fits. Delete files you no longer need, or upgrade to keep them all.`
              )}
            </CompoundAlertDescription>
          </div>
        </CompoundAlert>
      ) : null}
      <FileManager canUpload />
    </section>
  )
}
