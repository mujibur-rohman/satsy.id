"use client"

import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { googleSignInUrl } from "@/lib/api/auth"
import { useSession } from "@/hooks/use-session"
import { useI18n } from "@/components/locale-provider"
import { ROUTES } from "@/lib/routes"
import { cn } from "@/lib/utils"

/**
 * Satu tombol untuk tiga keadaan. Halaman depan tetap bisa dibuka siapa pun,
 * termasuk pengguna yang sudah masuk — jadi ajakannya yang menyesuaikan, bukan
 * halamannya yang dialihkan.
 *
 * Sesi sudah di-prefetch di server dan diserahkan lewat HydrationBoundary,
 * jadi keadaannya sudah benar sejak render pertama.
 */
export function SignInCta({
  variant = "default",
  className,
}: {
  variant?: "default" | "outline"
  className?: string
}) {
  const { user, isPending } = useSession()
  const { locale, t } = useI18n()
  const shape = cn("min-h-12 px-5 text-label", className)

  if (isPending) {
    return <Skeleton className={cn("h-12 w-56 rounded-lg", className)} />
  }

  if (!user) {
    return (
      <Button
        variant={variant}
        className={shape}
        nativeButton={false}
        render={<a href={googleSignInUrl(undefined, locale)} />}
      >
        {t("Lanjutkan dengan Google", "Continue with Google")}
        <ArrowRightIcon data-icon="inline-end" />
      </Button>
    )
  }

  if (!user.onboardedAt) {
    return (
      <Button
        variant={variant}
        className={shape}
        nativeButton={false}
        render={<Link href={ROUTES.onboarding} />}
      >
        {t("Lanjutkan onboarding", "Continue onboarding")}
        <ArrowRightIcon data-icon="inline-end" />
      </Button>
    )
  }

  return (
    <Button
      variant={variant}
      className={shape}
      nativeButton={false}
      render={<Link href={ROUTES.dashboard} />}
    >
      {t("Buka dashboard", "Open dashboard")}
      <ArrowRightIcon data-icon="inline-end" />
    </Button>
  )
}
