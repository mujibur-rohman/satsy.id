"use client"

import { LandmarkIcon, QrCodeIcon, StoreIcon, WalletIcon } from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import type { PaymentChannel, PaymentGroup } from "@/lib/api/types"
import { ChoiceGroup } from "./choice-group"

/**
 * Dua tingkat: dulu cara bayarnya (scan, transfer, aplikasi, kasir), lalu —
 * kalau ada lebih dari satu — bank atau aplikasinya. Daftarnya datang dari
 * Tripay, jadi channel yang dimatikan di dashboard ikut hilang dari sini.
 */
export function PaymentMethodOptions({
  groups,
  channel,
  onChange,
}: {
  /** Hanya channel yang bisa menerima total pesanan ini. */
  groups: Map<PaymentGroup, PaymentChannel[]>
  channel: PaymentChannel
  onChange: (code: string) => void
}) {
  const { t } = useI18n()
  const inGroup = groups.get(channel.group) ?? []

  const copy: Record<
    PaymentGroup,
    {
      title: string
      badge?: string
      description: string
      icon: React.ReactNode
    }
  > = {
    qris: {
      title: "QRIS",
      badge: t("Paling cepat", "Fastest"),
      description: t(
        "Scan pakai e-wallet atau m-banking apa aja.",
        "Scan with any e-wallet or mobile banking app."
      ),
      icon: <QrCodeIcon />,
    },
    virtual_account: {
      title: "Virtual account",
      description: t(
        `Transfer dari ${namesOf(groups.get("virtual_account"))}.`,
        `Transfer from ${namesOf(groups.get("virtual_account"))}.`
      ),
      icon: <LandmarkIcon />,
    },
    ewallet: {
      title: "E-wallet",
      description: t(
        `Bayar di aplikasi ${namesOf(groups.get("ewallet"))}.`,
        `Pay in ${namesOf(groups.get("ewallet"))}.`
      ),
      icon: <WalletIcon />,
    },
    retail: {
      title: t("Gerai retail", "Retail store"),
      description: t(
        `Bayar tunai di kasir ${namesOf(groups.get("retail"))}.`,
        `Pay cash at a ${namesOf(groups.get("retail"))} cashier.`
      ),
      icon: <StoreIcon />,
    },
  }

  return (
    <div className="flex flex-col gap-4">
      <ChoiceGroup
        legend={t("Metode pembayaran", "Payment method")}
        name="method"
        value={channel.group}
        onChange={(group) => onChange(groups.get(group)![0].code)}
        options={[...groups.keys()].map((group) => ({
          value: group,
          ...copy[group],
        }))}
      />

      {inGroup.length > 1 ? (
        <ChoiceGroup
          legend={
            channel.group === "virtual_account"
              ? t("Bank", "Bank")
              : channel.group === "ewallet"
                ? t("Aplikasi", "App")
                : t("Tempat bayar", "Where to pay")
          }
          name="channel"
          value={channel.code}
          onChange={onChange}
          className="grid-cols-1 min-[420px]:grid-cols-2"
          options={inGroup.map((option) => ({
            value: option.code,
            title: shortName(option),
            icon: option.iconUrl ? (
              // Bukan `next/image`: logonya milik Tripay dan bisa berganti
              // tanpa kabar, jadi tidak ada gunanya dioptimasi di build.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={option.iconUrl}
                alt=""
                className="h-auto max-h-5 w-full object-contain"
              />
            ) : undefined,
          }))}
        />
      ) : null}
    </div>
  )
}

/** "BRI Virtual Account" cukup ditulis "BRI" di bawah judul Bank. */
function shortName(channel: PaymentChannel): string {
  return channel.group === "virtual_account"
    ? channel.name.replace(/\s*virtual account\s*/i, "").trim() || channel.name
    : channel.name
}

function namesOf(channels: PaymentChannel[] | undefined): string {
  const names = (channels ?? []).map(shortName)
  if (names.length <= 3) return names.join(", ")
  return `${names.slice(0, 3).join(", ")}, +${names.length - 3}`
}
