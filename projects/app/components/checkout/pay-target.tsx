"use client"

import { ExternalLinkIcon } from "lucide-react"

import { formatRupiah } from "@/lib/format"
import { CopyRow } from "@/components/copy-row"
import { useI18n } from "@/components/locale-provider"
import { buttonVariants } from "@/components/mantine/primitives"
import type { Payment } from "@/lib/api/types"

/**
 * Yang dipakai untuk membayar, menurut apa yang diberikan channelnya: QR untuk
 * discan, nomor untuk ditransfer, atau — untuk e-wallet — halaman Tripay.
 */
export function PayTarget({
  payment,
  amount,
  method,
}: {
  payment: Payment
  amount: string
  method: string
}) {
  const { t } = useI18n()
  const hostedPage = payment.checkoutUrl ? (
    <a
      href={payment.checkoutUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonVariants({
        variant: payment.qrUrl || payment.payCode ? "text" : "filled",
        className:
          payment.qrUrl || payment.payCode
            ? "h-11 w-fit px-0"
            : "min-h-12 w-full",
      })}
    >
      {payment.qrUrl || payment.payCode
        ? t("Buka halaman pembayar", "Open payment page")
        : t(`Bayar di ${method}`, `Pay with ${method}`)}
      <ExternalLinkIcon data-icon="inline-end" aria-hidden="true" />
    </a>
  ) : null

  if (payment.qrUrl) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-background p-6">
        {/* QR harus di atas latar putih agar terbaca kamera, juga di mode gelap. */}
        <div className="rounded-xl bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- gambar QR dari Tripay, berbeda tiap tagihan */}
          <img
            src={payment.qrUrl}
            alt={t(
              `Kode QRIS untuk membayar ${amount}`,
              `QRIS code to pay ${amount}`
            )}
            width={240}
            height={240}
            className="size-60 max-w-full"
          />
        </div>
        <p className="text-center text-label text-muted-foreground">
          {t(
            "Scan pakai aplikasi bank atau e-wallet apa aja. Bayar dari ponsel ini? Screenshot QR-nya, lalu unggah di aplikasi e-wallet.",
            "Scan with any bank or e-wallet app. Paying from this phone? Screenshot the QR and upload it in your e-wallet app."
          )}
        </p>
        {hostedPage}
      </div>
    )
  }

  if (payment.payCode) {
    return (
      <div className="flex flex-col gap-3">
        <CopyRow
          label={
            payment.method.endsWith("va")
              ? t(`Nomor ${method}`, `${method} number`)
              : t("Kode bayar", "Payment code")
          }
          value={payment.payCode}
        />
        <CopyRow
          label={t("Jumlah transfer", "Amount")}
          value={String(payment.amountIdr)}
          displayValue={formatRupiah(payment.amountIdr)}
        />
        <p className="text-caption text-muted-foreground">
          {t(
            "Transfer tepat sesuai jumlahnya. Nomor ini hanya untuk tagihan ini.",
            "Transfer the exact amount. This number is only for this bill."
          )}
        </p>
        {hostedPage}
      </div>
    )
  }

  return hostedPage ? (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-background p-6">
      <p className="text-body text-foreground">
        {t(
          `Pembayaran ${method} diselesaikan di halaman Tripay. Setelah bayar, kembali ke sini.`,
          `${method} payments are completed on Tripay's page. Come back here after paying.`
        )}
      </p>
      {hostedPage}
    </div>
  ) : null
}
