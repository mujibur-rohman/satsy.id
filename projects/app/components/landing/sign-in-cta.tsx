"use client"

import Link from "@/components/app-link"
import Image from "next/image"
import { ArrowRightIcon } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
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
  compact = false,
  guestLabel,
}: {
  variant?: "filled" | "outlined"
  className?: string
  compact?: boolean
  guestLabel?: string
}) {
  const { user, isPending } = useSession()
  const { locale, t } = useI18n()
  const shape = cn(
    "satsy-sign-in",
    compact ? "min-h-10 px-3 text-sm sm:px-4" : "min-h-12 px-5 text-label",
    className
  )

  if (isPending) {
    return (
      <Skeleton
        className={cn(
          compact ? "h-10 w-16 rounded-lg sm:w-32" : "h-12 w-56 rounded-lg",
          className
        )}
      />
    )
  }

  if (!user) {
    return (
      <Dialog>
        <DialogTrigger
          data-cta-variant={variant}
          className={buttonVariants({ variant, className: shape })}
        >
          {compact ? (
            <>
              <span className="sm:hidden">{t("Mulai", "Start")}</span>
              <span className="hidden sm:inline">
                {t("Mulai sekarang", "Get started")}
              </span>
            </>
          ) : (
            <>
              {guestLabel ??
                t("Yuk, mulai bareng Satsy", "Let's get started with Satsy")}
              <ArrowRightIcon data-icon="inline-end" />
            </>
          )}
        </DialogTrigger>
        <DialogContent className="gap-6 p-6 sm:p-7">
          <DialogHeader className="gap-2 pr-6">
            <DialogTitle className="text-xl leading-tight font-semibold">
              {t("Mulai bareng Satsy", "Get started with Satsy")}
            </DialogTitle>
            <DialogDescription>
              {t(
                "Masuk dengan akun Google untuk mulai pakai Satsy.",
                "Sign in with your Google account to start using Satsy."
              )}
            </DialogDescription>
          </DialogHeader>
          <a
            href={googleSignInUrl(undefined, locale)}
            className={buttonVariants({
              variant: "outlined",
              className:
                "min-h-12 w-full gap-3 px-4 text-label text-primary-text",
            })}
          >
            <Image src="/google-logo.svg" alt="" width={20} height={20} />
            {t("Lanjutkan dengan Google", "Continue with Google")}
          </a>
        </DialogContent>
      </Dialog>
    )
  }

  if (!user.onboardedAt) {
    return (
      <Link
        data-cta-variant={variant}
        href={ROUTES.onboarding}
        className={buttonVariants({ variant, className: shape })}
      >
        {compact
          ? t("Lanjutkan", "Continue")
          : t("Lanjutkan onboarding", "Continue onboarding")}
        {!compact && <ArrowRightIcon data-icon="inline-end" />}
      </Link>
    )
  }

  return (
    <Link
      data-cta-variant={variant}
      href={ROUTES.dashboard}
      className={buttonVariants({ variant, className: shape })}
    >
      {compact
        ? t("Dashboard", "Dashboard")
        : t("Buka dashboard", "Open dashboard")}
      {!compact && <ArrowRightIcon data-icon="inline-end" />}
    </Link>
  )
}
