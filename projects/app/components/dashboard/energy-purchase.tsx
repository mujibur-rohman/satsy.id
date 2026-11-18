"use client"
import { TextInput } from "@mantine/core"

import * as React from "react"
import { useRouter } from "@/hooks/use-app-router"
import { toast } from "@/components/mantine/notifications"

import { useI18n } from "@/components/locale-provider"
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/mantine/primitives"
import { useBilling } from "@/hooks/use-billing"
import { usePaymentChannels } from "@/hooks/use-checkout"
import { billingApi } from "@/lib/api/billing"
import { messageForUser } from "@/lib/api/error"
import { formatRupiah } from "@/lib/format"
import { paymentRoute } from "@/lib/routes"
import { PaymentMethodOptions } from "@/components/checkout/payment-method-options"
import { channelsByGroup } from "@/lib/checkout"
import { ToggleGroup, ToggleGroupItem } from "@/components/mantine/overlays"

const ENERGY_OPTIONS = [100, 200, 500] as const

export function EnergyPurchase() {
  const { locale, t } = useI18n()
  const router = useRouter()
  const { data: billing } = useBilling()
  const channels = usePaymentChannels(Boolean(billing?.configured))
  const [units, setUnits] = React.useState(100)
  const [method, setMethod] = React.useState("")
  const [pending, setPending] = React.useState(false)
  const amount = units * 100
  const available = (channels.data ?? []).filter(
    (channel) =>
      (!channel.minAmount || amount >= channel.minAmount) &&
      (!channel.maxAmount || amount <= channel.maxAmount)
  )
  const selected = available.some((channel) => channel.code === method)
    ? method
    : available[0]?.code
  const groups = channelsByGroup(channels.data ?? [], amount)
  const channel = available.find((item) => item.code === selected)
  const valid = Number.isSafeInteger(units) && units >= 100 && units <= 100000

  async function buy() {
    if (!valid || !selected || pending) return
    setPending(true)
    try {
      const payment = await billingApi.checkoutEnergy(
        units,
        selected,
        crypto.randomUUID()
      )
      router.push(paymentRoute(payment.id))
    } catch (error) {
      toast.error(messageForUser(error))
      setPending(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("Beli energy tambahan", "Buy more energy")}</CardTitle>
        <CardDescription>
          {t(
            "Tersedia untuk semua paket, termasuk Gratis. Energy tambahan berlaku sampai isi ulang berikutnya.",
            "Available on every plan, including Free. Extra energy lasts until the next refill."
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <label
          className="flex flex-col gap-2 text-label"
          htmlFor="energy-units"
        >
          {t("Jumlah energy", "Energy amount")}
          <TextInput
            id="energy-units"
            type="number"
            min={100}
            max={100000}
            step={1}
            value={units}
            onChange={(event) => setUnits(Number(event.target.value))}
            description={t(
              "Minimal 100 energy. Rp100 per energy.",
              "Minimum 100 energy. Rp100 per energy."
            )}
            error={
              !valid
                ? t(
                    "Isi bilangan bulat 100–100.000.",
                    "Enter a whole number from 100 to 100,000."
                  )
                : undefined
            }
          />
        </label>
        <ToggleGroup
          value={[String(units)]}
          onValueChange={(value) => value[0] && setUnits(Number(value[0]))}
          aria-label={t("Pilihan jumlah energy", "Energy amount presets")}
          className="workspace-energy-presets w-full"
        >
          {ENERGY_OPTIONS.map((option) => (
            <ToggleGroupItem key={option} value={String(option)}>
              {option} energy
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-body font-semibold" data-numeric>
          {formatRupiah(valid ? amount : 0, locale)}
        </p>
        {billing?.configured && channel ? (
          <PaymentMethodOptions
            groups={groups}
            channel={channel}
            onChange={setMethod}
          />
        ) : billing?.configured && !channels.isPending ? (
          <p className="text-caption text-muted-foreground">
            {t(
              "Tidak ada metode pembayaran untuk nominal ini.",
              "No payment method is available for this amount."
            )}
          </p>
        ) : null}
        <Button
          onClick={buy}
          disabled={!valid || !selected || pending || !billing?.configured}
          loading={pending}
        >
          {t("Lanjut ke pembayaran", "Continue to payment")}
        </Button>
        {billing && !billing.configured ? (
          <p className="text-caption text-muted-foreground">
            {t("Pembayaran belum tersedia.", "Payments are not available yet.")}
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}
