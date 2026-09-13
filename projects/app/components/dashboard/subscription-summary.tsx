"use client"

import { TriangleAlertIcon } from "lucide-react"

import { UsageMeters } from "@/components/dashboard/usage-meters"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { useBilling } from "@/hooks/use-billing"
import { useTestPlan } from "@/hooks/use-billing"
import { useSession } from "@/hooks/use-session"
import type { UserPlan } from "@/lib/api/types"
import { formatDate, formatRupiah } from "@/lib/format"
import { planName } from "@/lib/plans"
import { useI18n } from "@/components/locale-provider"
import { Button } from "@/components/ui/button"
import { checkoutRoute } from "@/lib/routes"
import Link from "next/link"

export function SubscriptionSummary() {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const { data: billing, isPending, isError } = useBilling()

  if (isPending) {
    return <Skeleton className="rounded-card h-96 w-full" />
  }

  if (isError) {
    return (
      <p className="text-body text-destructive-text">
        {t(
          "Data langganan belum bisa diambil. Muat ulang halaman ini.",
          "Subscription data could not be loaded. Reload this page."
        )}
      </p>
    )
  }

  const plan: UserPlan = user?.plan ?? "free"
  const until = user?.planExpiresAt ?? billing.subscription?.currentPeriodEnd

  return (
    <div className="flex flex-col gap-6">
      {billing.storagePurgeAt ? (
        <Alert variant="destructive">
          <TriangleAlertIcon />
          <AlertTitle>
            {t(
              "File akan dihapus dalam masa tenggang",
              "Files scheduled for deletion"
            )}
          </AlertTitle>
          <AlertDescription>
            {t(
              `File lama masih bisa diunduh sampai ${formatDate(billing.storagePurgeAt, user?.timezone)}. Setelah itu file dihapus permanen dari penyimpanan. Upgrade sebelum tanggal tersebut untuk mempertahankannya.`,
              `Existing files remain downloadable until ${formatDate(billing.storagePurgeAt, user?.timezone, locale)}. After that, they are permanently deleted from storage. Upgrade before that date to keep them.`
            )}
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-3">
            <CardTitle className="text-h2">{planName(plan, locale)}</CardTitle>
            {billing.subscription?.status === "past_due" ? (
              <Badge variant="destructive">
                {t("Perlu diperpanjang", "Renewal needed")}
              </Badge>
            ) : null}
          </div>
          <CardDescription>
            {plan === "free"
              ? t(
                  `Pro ${formatRupiah(billing.prices.pro_monthly)} sebulan: WhatsApp, pengingat tanpa batas, voice note, dan file. Max ${formatRupiah(billing.prices.max_monthly)} melepas semua sisa batasnya.`,
                  `Pro ${formatRupiah(billing.prices.pro_monthly, locale)} a month: WhatsApp, unlimited reminders, voice notes, and files. Max ${formatRupiah(billing.prices.max_monthly, locale)} removes every remaining cap.`
                )
              : plan === "pro"
                ? t(
                    `${until ? `Berlaku sampai ${formatDate(until, user?.timezone)}. ` : ""}Max ${formatRupiah(billing.prices.max_monthly)} melepas batas tugas, acara, dan catatan.`,
                    `${until ? `Valid until ${formatDate(until, user?.timezone, locale)}. ` : ""}Max ${formatRupiah(billing.prices.max_monthly, locale)} removes the task, event, and note caps.`
                  )
                : until
                  ? t(
                      `Berlaku sampai ${formatDate(until, user?.timezone)}.`,
                      `Valid until ${formatDate(until, user?.timezone, locale)}.`
                    )
                  : t("Aktif.", "Active.")}
          </CardDescription>
        </CardHeader>

        {billing.configured ? null : (
          <CardContent>
            <p className="text-caption text-muted-foreground">
              {t(
                "Pembayaran belum aktif. Untuk testing, kamu bisa mengganti paket langsung di sini.",
                "Payments are not active. For testing, you can change your plan directly here."
              )}
            </p>
            <TestPlanControls currentPlan={plan} />
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-h3">{t("Pemakaian", "Usage")}</CardTitle>
          <CardDescription>
            {t(
              "Pengingat dan tugas dihitung per hari; sisanya per bulan berjalan di zona waktumu. Kalau ada yang mentok, Satsy memberi tahu di chat sebelum menolak.",
              "Reminders and tasks are counted per day; everything else per calendar month in your timezone. Satsy warns you in chat before a limit blocks anything."
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UsageMeters usage={billing.usage} />
        </CardContent>
      </Card>
    </div>
  )
}

function TestPlanControls({ currentPlan }: { currentPlan: UserPlan }) {
  const { t } = useI18n()
  const changePlan = useTestPlan()
  const plans = currentPlan === "free" ? ["pro", "max"] : ["free", "pro", "max"]
  const available = plans.filter((plan) => plan !== currentPlan)

  return (
    <div className="mt-5 flex flex-wrap gap-2">
      {available.map((plan) =>
        plan === "free" ? (
          <Button
            key={plan}
            variant="outline"
            disabled={changePlan.isPending}
            onClick={() => changePlan.mutate("free")}
          >
            {t("Putus plan", "Disconnect plan")}
          </Button>
        ) : (
          // Paket berbayar lewat checkout, sama seperti dari onboarding.
          <Button
            key={plan}
            variant="secondary"
            nativeButton={false}
            render={<Link href={checkoutRoute(plan as "pro" | "max")} />}
          >
            {t(
              `Pakai ${planName(plan, "id-ID")}`,
              `Use ${planName(plan, "en-US")}`
            )}
          </Button>
        )
      )}
    </div>
  )
}
