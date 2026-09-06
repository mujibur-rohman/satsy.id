"use client"

import { CopyIcon, SendIcon } from "lucide-react"
import { toast } from "sonner"

import { Mascot } from "@/components/mascot"
import { Button } from "@/components/ui/button"
import type { ChannelSelection } from "@/lib/api/types"

/**
 * Setelah layar kanal, penautannya terjadi di luar web. Halaman ini cuma
 * menyerahkan yang dibutuhkan: deep link untuk Telegram, kode untuk WhatsApp.
 *
 * Kalau dua-duanya dipilih, Telegram lebih dulu (F01 §4.5) — yang instan
 * diselesaikan duluan supaya pengguna sudah punya kanal yang berfungsi sebelum
 * menghadapi langkah yang lebih repot.
 */
export function ChannelHandoff({ selection }: { selection: ChannelSelection }) {
  const { telegram, whatsapp, whatsappDeferred } = selection

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-2xl flex-col gap-6 px-4 py-8 sm:px-8 sm:py-12">
      <header className="flex flex-col items-center gap-4 text-center">
        <Mascot pose="celebrating" size={140} decorative />
        <div className="flex flex-col gap-2">
          <h1 className="text-h1 text-foreground">
            Satsy siap nemenin harimu.
          </h1>
          <p className="max-w-[70ch] text-body text-muted-foreground">
            Sambungkan chat kamu, lalu kirim hal pertama yang mau kamu ingat.
          </p>
        </div>
      </header>

      {telegram ? (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-card">
          <div className="flex flex-col gap-1">
            <h2 className="text-h3 text-foreground">Telegram</h2>
            <p className="text-body text-muted-foreground">
              Buka chat satsy, lalu ikuti petunjuk di Telegram untuk
              menyambungkan akun kamu.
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
            Buka satsy di Telegram
          </Button>
        </section>
      ) : null}

      {whatsapp ? (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-6 shadow-card">
          <div className="flex flex-col gap-1">
            <h2 className="text-h3 text-foreground">WhatsApp</h2>
            <p className="text-body text-muted-foreground">
              Simpan nomor ini, lalu kirim kodenya ke sana lewat WhatsApp.
              Kodenya berlaku 15 menit.
            </p>
          </div>

          <CopyRow label="Nomor" value={whatsapp.phoneNumber} />
          <CopyRow label="Kode" value={whatsapp.code} />
        </section>
      ) : null}

      {whatsappDeferred ? (
        <p className="max-w-[70ch] text-body text-muted-foreground">
          WhatsApp menyusul. Kirim catatan pertama lewat Telegram, lalu satsy
          akan bantu sambungkan WhatsApp dari sana.
        </p>
      ) : null}
    </div>
  )
}

function CopyRow({ label, value }: { label: string; value: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`${label} disalin`)
    } catch {
      toast.error("Penyalinan diblokir browser. Salin manual dari layar.")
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
        aria-label={`Salin ${label.toLowerCase()}`}
      >
        <CopyIcon />
      </Button>
    </div>
  )
}
