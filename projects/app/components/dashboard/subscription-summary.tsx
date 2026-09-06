"use client"

import { UsageMeters } from "@/components/dashboard/usage-meters"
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
import { useSession } from "@/hooks/use-session"
import type { UserPlan } from "@/lib/api/types"
import { formatDate, formatRupiah } from "@/lib/format"

const PLAN_LABELS: Record<UserPlan, string> = {
  free: "Gratis",
  trial: "Masa coba Pro",
  pro: "Pro",
}

export function SubscriptionSummary() {
  const { user } = useSession()
  const { data: billing, isPending, isError } = useBilling()

  if (isPending) {
    return <Skeleton className="rounded-card h-96 w-full" />
  }

  if (isError) {
    return (
      <p className="text-body text-destructive-text">
        Data langganan belum bisa diambil. Muat ulang halaman ini.
      </p>
    )
  }

  const plan: UserPlan = user?.plan ?? "free"
  const until = user?.planExpiresAt ?? billing.subscription?.currentPeriodEnd

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-3">
            <CardTitle className="text-h2">{PLAN_LABELS[plan]}</CardTitle>
            {billing.subscription?.status === "past_due" ? (
              <Badge variant="destructive">Perlu diperpanjang</Badge>
            ) : null}
          </div>
          <CardDescription>
            {plan === "free"
              ? `Pro ${formatRupiah(billing.prices.pro_monthly)} sebulan: WhatsApp, tanpa batas pengingat, dan kuota yang jauh lebih longgar.`
              : until
                ? `Berlaku sampai ${formatDate(until, user?.timezone)}.`
                : "Aktif."}
          </CardDescription>
        </CardHeader>

        {billing.configured ? null : (
          <CardContent>
            <p className="text-caption text-muted-foreground">
              Pembayaran belum aktif di server ini. Sementara ini paket hanya
              bisa diubah lewat obrolan dengan Satsy.
            </p>
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-h3">Pemakaian bulan ini</CardTitle>
          <CardDescription>
            Terhitung sejak awal bulan berjalan. Kalau ada yang mentok, Satsy
            memberi tahu di chat sebelum menolak.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UsageMeters usage={billing.usage} user={user} />
        </CardContent>
      </Card>
    </div>
  )
}
