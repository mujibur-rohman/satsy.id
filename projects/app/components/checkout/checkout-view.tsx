"use client"

import * as React from "react"
import Link from "@/components/app-link"
import { useRouter } from "@/hooks/use-app-router"
import { ArrowLeftIcon } from "lucide-react"
import { toast } from "@/components/mantine/notifications"

import { useI18n } from "@/components/locale-provider"
import { PublicLanguageSwitcher } from "@/components/public-language-switcher"
import { Skeleton } from "@/components/mantine/primitives"
import { useBilling } from "@/hooks/use-billing"
import {
  useActivatePlan,
  useCheckout,
  usePaymentChannels,
} from "@/hooks/use-checkout"
import { useSession } from "@/hooks/use-session"
import type { BillingPeriod } from "@/lib/api/types"
import {
  activeTierOf,
  billingPlanOf,
  channelsByGroup,
  type PaidTier,
} from "@/lib/checkout"
import { planName } from "@/lib/plans"
import { ROUTES, checkoutRoute, paymentRoute } from "@/lib/routes"
import { PeriodOptions, PlanOptions } from "./checkout-options"
import { OrderSummary } from "./order-summary"
import { PaymentMethodOptions } from "./payment-method-options"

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
  const { user } = useSession()
  const { data: billing, isPending, isError } = useBilling()
  const configured = billing?.configured ?? false
  const channels = usePaymentChannels(configured)
  const activate = useActivatePlan()
  const checkout = useCheckout()
  const [tier, setTier] = React.useState(initialTier)
  const [period, setPeriod] = React.useState(initialPeriod)
  const [preferredChannel, setPreferredChannel] = React.useState<string | null>(
    null
  )
  // Satu kunci per paket + metode. Klik ganda memakai kunci yang sama, jadi
  // server hanya membuat satu tagihan; ganti pilihan berarti tagihan baru.
  const requestKeys = React.useRef(new Map<string, string>())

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

  const plan = billingPlanOf(tier, period)
  // Pro ke Max dengan periode sama: server menagih sisa harinya saja.
  const upgrade = billing?.upgrade?.plan === plan ? billing.upgrade : null
  const total = upgrade?.amountIdr ?? billing?.prices[plan] ?? 0
  const groups = channelsByGroup(channels.data ?? [], total)
  const usable = [...groups.values()].flat()
  // Channel pilihan yang tidak bisa menerima total baru (misalnya batas
  // nominal saat pindah ke tahunan) jatuh ke channel pertama yang bisa.
  const channel =
    usable.find((option) => option.code === preferredChannel) ??
    usable[0] ??
    null

  function pay() {
    if (!configured) {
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
      return
    }
    if (!channel) return

    const slot = `${plan}:${channel.code}`
    const requestKey = requestKeys.current.get(slot) ?? crypto.randomUUID()
    requestKeys.current.set(slot, requestKey)

    checkout.mutate(
      { plan, method: channel.code, requestKey },
      { onSuccess: (payment) => router.push(paymentRoute(payment.id)) }
    )
  }

  const pending =
    activate.isPending ||
    activate.isSuccess ||
    checkout.isPending ||
    checkout.isSuccess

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
            "Cek paketnya, pilih cara bayar, lalu bayar. Paketnya masih bisa diganti di sini.",
            "Check the plan, pick how to pay, then pay. You can still switch plans here."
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
            {!configured ? null : channels.isPending ? (
              <Skeleton className="h-64 w-full rounded-xl" />
            ) : channel ? (
              <PaymentMethodOptions
                groups={groups}
                channel={channel}
                onChange={setPreferredChannel}
              />
            ) : (
              <p className="text-body text-destructive-text">
                {channels.isError
                  ? t(
                      "Metode pembayaran belum bisa dimuat. Muat ulang halaman ini.",
                      "Payment methods could not be loaded. Reload this page."
                    )
                  : t(
                      "Belum ada metode pembayaran yang bisa dipakai. Coba lagi nanti.",
                      "No payment method is available right now. Try again later."
                    )}
              </p>
            )}
          </div>

          <OrderSummary
            tier={tier}
            period={period}
            prices={billing.prices}
            upgrade={upgrade}
            configured={configured}
            channel={channel}
            activeTier={activeTierOf(user)}
            activeUntil={user?.planExpiresAt ?? null}
            timeZone={user?.timezone}
            pending={pending}
            onPay={pay}
          />
        </div>
      )}
    </div>
  )
}
