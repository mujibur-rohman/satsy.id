"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"
import { toast } from "sonner"

import { useI18n } from "@/components/locale-provider"
import { PublicLanguageSwitcher } from "@/components/public-language-switcher"
import { Skeleton } from "@/components/ui/skeleton"
import { useBilling } from "@/hooks/use-billing"
import { useActivatePlan } from "@/hooks/use-checkout"
import type { BillingPeriod } from "@/lib/api/types"
import type { PaidTier, PaymentMethod } from "@/lib/checkout"
import { planName } from "@/lib/plans"
import { ROUTES, checkoutRoute } from "@/lib/routes"
import {
  PaymentMethodOptions,
  PeriodOptions,
  PlanOptions,
} from "./checkout-options"
import { OrderSummary } from "./order-summary"

export function CheckoutView({
  initialTier,
  initialPeriod,
  onboarding,
}: {
  initialTier: PaidTier
  initialPeriod: BillingPeriod
  /** Dibuka dari layar pilih paket, sebelum onboarding selesai. */
  onboarding: boolean
}) {
  const { locale, t } = useI18n()
  const router = useRouter()
  const { data: billing, isPending, isError } = useBilling()
  const activate = useActivatePlan()
  const [tier, setTier] = React.useState(initialTier)
  const [period, setPeriod] = React.useState(initialPeriod)
  // Belum dikirim ke server: gateway uji tidak menagih apa pun. Pilihannya
  // disimpan supaya tinggal diteruskan saat checkout sungguhan tersambung.
  const [method, setMethod] = React.useState<PaymentMethod>("qris")

  // URL ikut pilihan terakhir, supaya muat ulang tidak mengembalikan paket
  // awal. `history` langsung, karena tidak ada data server yang perlu diambil.
  React.useEffect(() => {
    window.history.replaceState(null, "", checkoutRoute(tier, period))
  }, [tier, period])

  const back = onboarding
    ? {
        href: ROUTES.onboarding,
        label: t("Kembali ke pilihan paket", "Back to plans"),
      }
    : {
        href: ROUTES.subscription,
        label: t("Kembali ke Langganan", "Back to Subscription"),
      }

  function pay() {
    activate.mutate(
      { tier, period, onboarding },
      {
        onSuccess: () => {
          const name = planName(tier, locale)
          toast.success(t(`Paket ${name} aktif`, `${name} is active`))
          router.push(onboarding ? ROUTES.onboarding : ROUTES.subscription)
        },
      }
    )
  }

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-5xl flex-col gap-6 px-4 py-4 sm:gap-8 sm:px-8 sm:py-8">
      <div className="flex items-center justify-between gap-4">
        <Link
          href={back.href}
          className="-ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-label text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          {back.label}
        </Link>
        <PublicLanguageSwitcher />
      </div>

      <header className="flex flex-col gap-2">
        <h1 className="font-sans text-3xl font-bold tracking-tight text-balance text-foreground sm:text-4xl">
          {t("Selesaikan langganan", "Finish subscribing")}
        </h1>
        <p className="max-w-[52ch] text-body text-pretty text-muted-foreground">
          {t(
            "Cek paketnya, pilih cara bayar, lalu aktifkan. Paketnya masih bisa diganti di sini.",
            "Check the plan, pick how to pay, then activate. You can still switch plans here."
          )}
        </p>
      </header>

      {isPending ? (
        <Skeleton className="h-[560px] w-full rounded-3xl" />
      ) : isError ? (
        <p className="text-body text-destructive-text">
          {t(
            "Harga paket belum bisa diambil. Muat ulang halaman ini.",
            "Plan prices could not be loaded. Reload this page."
          )}
        </p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
          <div className="flex flex-col gap-8 rounded-3xl border border-border bg-card p-6 shadow-xs sm:p-8">
            <PlanOptions
              tier={tier}
              prices={billing.prices}
              onChange={setTier}
            />
            <PeriodOptions
              tier={tier}
              period={period}
              prices={billing.prices}
              onChange={setPeriod}
            />
            <PaymentMethodOptions method={method} onChange={setMethod} />
          </div>

          <OrderSummary
            tier={tier}
            period={period}
            prices={billing.prices}
            configured={billing.configured}
            pending={activate.isPending || activate.isSuccess}
            onPay={pay}
          />
        </div>
      )}
    </div>
  )
}
