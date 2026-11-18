"use client"

import * as React from "react"
import Link from "@/components/app-link"
import { useQueryClient } from "@tanstack/react-query"

import { useI18n } from "@/components/locale-provider"
import { Mascot } from "@/components/mascot"
import { buttonVariants } from "@/components/mantine/primitives"
import { useSession } from "@/hooks/use-session"
import type { Payment } from "@/lib/api/types"
import { tierOfPlan } from "@/lib/checkout"
import { formatDate } from "@/lib/format"
import { planName } from "@/lib/plans"
import { queryKeys } from "@/lib/query/keys"
import { ROUTES } from "@/lib/routes"
import { PaymentFacts } from "./payment-facts"
import { PaymentStatusBadge } from "./payment-status-badge"

export function PaymentPaid({
  payment,
  onboarding,
}: {
  payment: Payment
  onboarding: boolean
}) {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const queryClient = useQueryClient()
  const name = planName(tierOfPlan(payment.plan), locale)
  const energyPurchase = payment.kind === "energy"

  // Paket, sesi, dan langkah onboarding berubah di server saat pembayaran
  // masuk. Semuanya diambil ulang sekali, begitu layar ini tampil.
  React.useEffect(() => {
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.billing.summary() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.billing.payments() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.energy.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.session.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.onboarding.all }),
    ])
  }, [queryClient])

  return (
    <div className="flex flex-col items-start gap-6">
      <Mascot pose="celebrating" size={144} decorative />
      <div className="flex flex-col gap-2">
        <PaymentStatusBadge status="paid" />
        <h1 className="text-h1 text-balance text-foreground">
          {energyPurchase
            ? t(
                `${payment.energyUnits} energy sudah ditambahkan`,
                `${payment.energyUnits} energy added`
              )
            : t(`Satsy ${name} kamu aktif`, `Your Satsy ${name} is active`)}
        </h1>
        <p className="max-w-[52ch] text-body text-pretty text-muted-foreground">
          {energyPurchase
            ? t(
                "Energy tambahan siap dipakai sampai isi ulang berikutnya.",
                "Extra energy is ready to use until your next refill."
              )
            : user?.planExpiresAt
              ? t(
                  `Berlaku sampai ${formatDate(user.planExpiresAt, user.timezone)}. Bukti bayarnya dikirim ke ${user.email}.`,
                  `Valid until ${formatDate(user.planExpiresAt, user.timezone, locale)}. The receipt is on its way to ${user.email}.`
                )
              : t(
                  "Pembayaranmu sudah masuk, dan bukti bayarnya dikirim ke email.",
                  "Your payment is in, and the receipt is on its way to your email."
                )}
        </p>
      </div>

      <PaymentFacts payment={payment} timeZone={user?.timezone} />

      <div className="flex flex-col gap-3 sm:flex-row">
        {onboarding && !energyPurchase ? (
          <Link
            href={ROUTES.onboarding}
            className={buttonVariants({ className: "min-h-12" })}
          >
            {t("Lanjut pilih kanal chat", "Continue to pick a chat app")}
          </Link>
        ) : (
          <>
            <Link
              href={ROUTES.dashboard}
              className={buttonVariants({ className: "min-h-12" })}
            >
              {t("Ke dashboard", "Go to dashboard")}
            </Link>
            <Link
              href={ROUTES.subscription}
              className={buttonVariants({
                variant: "outlined",
                className: "min-h-12",
              })}
            >
              {t("Lihat langganan", "View subscription")}
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
