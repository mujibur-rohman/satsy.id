"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CheckIcon, CopyIcon, SendIcon } from "lucide-react"
import { toast } from "sonner"

import { Mascot } from "@/components/mascot"
import { useI18n } from "@/components/locale-provider"
import { PublicLanguageSwitcher } from "@/components/public-language-switcher"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { useChannels } from "@/hooks/use-channels"
import type { Channel, ChannelSelection } from "@/lib/api/types"
import { ROUTES } from "@/lib/routes"

/** Cukup sering supaya terasa seketika, cukup jarang supaya tidak berisik. */
const POLL_MS = 3000

/**
 * Setelah layar kanal, penautannya terjadi di luar web. Halaman ini cuma
 * menyerahkan yang dibutuhkan: deep link untuk Telegram, kode untuk WhatsApp.
 *
 * Kalau dua-duanya dipilih, Telegram lebih dulu (F01 §4.5) — yang instan
 * diselesaikan duluan supaya pengguna sudah punya kanal yang berfungsi sebelum
 * menghadapi langkah yang lebih repot.
 *
 * Penautannya sendiri terjadi di aplikasi chat, jadi halaman ini bertanya
 * berkala apakah kanalnya sudah muncul, lalu pindah sendiri ke dashboard. Tanpa
 * itu pengguna kembali dari Telegram ke layar yang sama dan menyangka
 * penautannya gagal.
 */
export function ChannelHandoff({ selection }: { selection: ChannelSelection }) {
  const { t } = useI18n()
  const { telegram, whatsapp, whatsappDeferred } = selection
  const router = useRouter()

  const expected: Channel[] = [
    ...(telegram ? (["telegram"] as const) : []),
    ...(whatsapp ? (["whatsapp"] as const) : []),
  ]
  const { data: channels } = useChannels({ poll: POLL_MS })
  const linked = new Set(channels?.map((link) => link.channel))
  const connected = expected.length > 0 && expected.every((c) => linked.has(c))

  React.useEffect(() => {
    if (!connected) return

    toast.success(t("Chat kamu udah tersambung", "Your chat is connected"))
    router.replace(ROUTES.dashboard)
  }, [connected, router, t])

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-2xl flex-col gap-6 px-4 py-8 sm:px-8 sm:py-12">
      <div className="flex justify-end">
        <PublicLanguageSwitcher />
      </div>
      <header className="flex flex-col items-center gap-4 text-center">
        <Mascot pose="celebrating" size={140} decorative />
        <div className="flex flex-col gap-2">
          <h1 className="text-h1 text-foreground">
            {t("Satsy siap nemenin harimu.", "Satsy is ready for your day.")}
          </h1>
          <p className="max-w-[70ch] text-body text-muted-foreground">
            {t(
              "Sambungkan chat kamu, lalu kirim hal pertama yang mau kamu ingat.",
              "Connect your chat, then send the first thing you want to remember."
            )}
          </p>
        </div>
      </header>

      {telegram ? (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-card">
          <div className="flex flex-col gap-1">
            <h2 className="text-h3 text-foreground">Telegram</h2>
            <p className="text-body text-muted-foreground">
              {t(
                "Buka chat satsy, lalu ikuti petunjuk di Telegram untuk menyambungkan akun kamu.",
                "Open the Satsy chat, then follow the instructions in Telegram to connect your account."
              )}
            </p>
          </div>
          <Button
            nativeButton={false}
            className="min-h-12 w-full sm:w-fit"
            render={
              <a href={telegram.deepLink} target="_blank" rel="noreferrer" />
            }
          >
            <SendIcon data-icon="inline-start" />
            {t("Buka satsy di Telegram", "Open Satsy in Telegram")}
          </Button>
          <Waiting linked={linked.has("telegram")} />
        </section>
      ) : null}

      {whatsapp ? (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-card">
          <div className="flex flex-col gap-1">
            <h2 className="text-h3 text-foreground">WhatsApp</h2>
            <p className="text-body text-muted-foreground">
              {t(
                "Simpan nomor ini, lalu kirim kodenya ke sana lewat WhatsApp. Kodenya berlaku 15 menit.",
                "Save this number, then send the code to it on WhatsApp. The code is valid for 15 minutes."
              )}
            </p>
          </div>

          <CopyRow label={t("Nomor", "Number")} value={whatsapp.phoneNumber} />
          <CopyRow label={t("Kode", "Code")} value={whatsapp.code} />
          <Button
            nativeButton={false}
            render={<a href={`https://wa.me/${whatsapp.phoneNumber.replace(/\D/g, "")}?text=${encodeURIComponent(whatsapp.code)}`} target="_blank" rel="noreferrer" />}
          >
            {t("Buka satsy di WhatsApp", "Open Satsy in WhatsApp")}
          </Button>
          <Waiting linked={linked.has("whatsapp")} />
        </section>
      ) : null}

      {whatsappDeferred ? (
        <p className="max-w-[70ch] text-body text-muted-foreground">
          {t(
            "WhatsApp menyusul. Kirim catatan pertama lewat Telegram, lalu satsy akan bantu sambungkan WhatsApp dari sana.",
            "WhatsApp comes next. Send your first note through Telegram, then Satsy will help you connect WhatsApp from there."
          )}
        </p>
      ) : null}

      {/* Jalan keluar yang selalu ada: menyambungkan nanti tidak boleh berarti
          terjebak di layar ini. */}
      <Button
        variant="ghost"
        nativeButton={false}
        className="min-h-12 w-full sm:w-fit"
        render={<a href={ROUTES.dashboard} />}
      >
        {t("Nanti aja, buka dashboard", "Do it later, open dashboard")}
      </Button>
    </div>
  )
}

function Waiting({ linked }: { linked: boolean }) {
  const { t } = useI18n()

  return linked ? (
    <p className="flex items-center gap-2 text-caption text-success-text">
      <CheckIcon className="size-4 shrink-0" aria-hidden="true" />
      {t(
        "Tersambung. Sebentar, aku bukakan dashboard.",
        "Connected. Opening your dashboard now."
      )}
    </p>
  ) : (
    <p
      className="flex items-center gap-2 text-caption text-muted-foreground"
      aria-live="polite"
    >
      <Spinner className="size-4 shrink-0" />
      {t("Nunggu kamu menyambungkan…", "Waiting for you to connect…")}
    </p>
  )
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const { t } = useI18n()

  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(t(`${label} disalin`, `${label} copied`))
    } catch {
      toast.error(
        t(
          "Penyalinan diblokir browser. Salin manual dari layar.",
          "Copying was blocked by your browser. Copy it manually from the screen."
        )
      )
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background p-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-caption text-muted-foreground">{label}</span>
        <span className="text-body-lg break-all text-foreground" data-numeric>
          {value}
        </span>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="min-h-12 min-w-12"
        onClick={copy}
        aria-label={t(
          `Salin ${label.toLowerCase()}`,
          `Copy ${label.toLowerCase()}`
        )}
      >
        <CopyIcon />
      </Button>
    </div>
  )
}
