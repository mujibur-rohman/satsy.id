"use client"

import { PlugZapIcon, TriangleAlertIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useI18n } from "@/components/locale-provider"
import { useSession } from "@/hooks/use-session"
import { googleSignInUrl } from "@/lib/api/auth"

/**
 * Contoh utuh dari strategi pengambilan data: definisi query yang sama sudah
 * di-prefetch di server (lihat app/(app)/dashboard/page.tsx), lalu dibaca
 * di sini lewat
 * TanStack Query — tanpa loading kedua saat halaman terbuka.
 */
export function ConnectionStatus() {
  const { locale, t } = useI18n()
  const { user, isPending, isError } = useSession()

  if (isPending) {
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-64" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="flex items-start gap-2 text-caption text-destructive-text">
        <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
        <p>
          {t(
            "API belum bisa dihubungi. Jalankan",
            "The API is unavailable. Run"
          )}{" "}
          <code className="text-primary-text">npm run start:dev</code>{" "}
          {t(
            "di projects/api, lalu muat ulang halaman ini.",
            "in projects/api, then reload this page."
          )}
        </p>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-body text-muted-foreground">
          {t(
            "API tersambung. Kamu belum masuk.",
            "The API is connected. You're not signed in."
          )}
        </p>
        <Button
          nativeButton={false}
          render={<a href={googleSignInUrl(undefined, locale)} />}
        >
          <PlugZapIcon data-icon="inline-start" />
          {t("Lanjutkan dengan Google", "Continue with Google")}
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Badge>{user.plan}</Badge>
      <p className="text-body text-muted-foreground">
        {t("Masuk sebagai", "Signed in as")}{" "}
        <span className="font-medium text-foreground">
          {user.displayName ?? user.email}
        </span>
        , {t("zona waktu", "time zone")} {user.timezone}.
      </p>
    </div>
  )
}
