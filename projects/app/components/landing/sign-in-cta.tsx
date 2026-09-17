"use client"

import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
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
  variant = "filled",
  className,
}: {
  variant?: "filled" | "outlined"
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
      <a
        href={googleSignInUrl(undefined, locale)}
        className={buttonVariants({ variant, className: shape })}
      >
        {t("Lanjutkan dengan Google", "Continue with Google")}
        <ArrowRightIcon data-icon="inline-end" />
      </a>
    )
  }

  if (!user.onboardedAt) {
    return (
      <Link
        href={ROUTES.onboarding}
        className={buttonVariants({ variant, className: shape })}
      >
        {t("Lanjutkan onboarding", "Continue onboarding")}
        <ArrowRightIcon data-icon="inline-end" />
      </Link>
    )
  }

  return (
    <Link
      href={ROUTES.dashboard}
      className={buttonVariants({ variant, className: shape })}
    >
      {t("Buka dashboard", "Open dashboard")}
      <ArrowRightIcon data-icon="inline-end" />
    </Link>
  )
}
