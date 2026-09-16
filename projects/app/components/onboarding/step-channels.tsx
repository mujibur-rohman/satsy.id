"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowRightIcon, LockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  FieldError,
  FieldGroup,
} from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { useI18n } from "@/components/locale-provider"
import { useChooseChannels } from "@/hooks/use-onboarding"
import type { Channel, ChannelSelection } from "@/lib/api/types"
import { checkoutRoute } from "@/lib/routes"
import { OnboardingShell } from "./onboarding-shell"

/**
 * F01 §4.5. Layar terakhir onboarding.
 *
 * WhatsApp ditampilkan meski terkunci, bukan disembunyikan: pengguna gratis
 * perlu tahu apa yang mereka lewatkan, dan ini titik paling wajar untuk
 * menawarkan Pro.
 */
export function StepChannels({
  whatsappAvailable,
  onLinked,
}: {
  whatsappAvailable: boolean
  onLinked: (selection: ChannelSelection) => void
}) {
  const { t } = useI18n()
  const [channels, setChannels] = React.useState<Channel[]>(["telegram"])
  const [showEmptyError, setShowEmptyError] = React.useState(false)

  const submit = useChooseChannels(onLinked)

  function onContinue() {
    // Minimal satu kanal wajib: akun tanpa kanal adalah akun yang tidak bisa
    // dipakai sama sekali.
    if (channels.length === 0) {
      setShowEmptyError(true)

      return
    }

    submit.mutate(channels)
  }

  return (
    <OnboardingShell
      step="channels"
      title={t(
        "Chat sehari-hari, sekarang lebih rapi.",
        "Your everyday chats, now more organized."
      )}
      description={
        whatsappAvailable
          ? t(
              "Pilih satu kanal aktif: Telegram atau WhatsApp. Chat dan pengingat hanya dikirim ke kanal pilihanmu.",
              "Choose one active channel: Telegram or WhatsApp. Chats and reminders only use your selected channel."
            )
          : t(
              "Mulai dari Telegram. Satsy siap bantu langsung dari chat kamu.",
              "Start with Telegram. Satsy is ready to help right from your chat."
            )
      }
      actions={
        <div className="flex w-full flex-col items-start gap-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-body text-muted-foreground">
            {t(
              "Kamu bisa mengganti nomor atau channel kapan saja nanti.",
              "You can change your number or channel any time later."
            )}
          </p>
          <Button
            className="min-h-14 w-full px-7 text-base sm:w-auto"
            onClick={onContinue}
            disabled={submit.isPending}
          >
            {submit.isPending ? <Spinner data-icon="inline-start" /> : null}
            {t("Hubungkan chat", "Connect chat")}
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </div>
      }
      planLayout
      largeTitle
    >
      <FieldGroup>
        <ToggleGroup
          value={channels}
          onValueChange={(value) => {
            if (value.length) {
              setChannels([value[value.length - 1] as Channel])
              setShowEmptyError(false)
            }
          }}
          multiple={false}
          variant="outline"
          size="lg"
          disabled={submit.isPending}
          aria-label={t("Kanal aktif", "Active channel")}
        >
          <ToggleGroupItem value="telegram">Telegram</ToggleGroupItem>
          {whatsappAvailable ? <ToggleGroupItem value="whatsapp">WhatsApp</ToggleGroupItem> : null}
        </ToggleGroup>
        {!whatsappAvailable ? <LockedWhatsApp /> : null}

        {showEmptyError ? (
          <FieldError>
            {t(
              "Pilih minimal satu tempat chat untuk mulai pakai satsy.",
              "Choose at least one chat app to start using Satsy."
            )}
          </FieldError>
        ) : null}
      </FieldGroup>
    </OnboardingShell>
  )
}

function LockedWhatsApp() {
  const { t } = useI18n()

  return (
    <div className="flex w-full flex-col gap-5 rounded-xl border border-border bg-background p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex items-center gap-5">
        <LockIcon
          className="size-10 shrink-0 rounded-lg bg-border p-3 text-muted-foreground"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-0.5">
          <p className="flex items-center gap-3 text-h3 text-foreground">
            WhatsApp
            <span className="rounded-md bg-border px-2 py-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Pro
            </span>
          </p>
          <p className="text-body text-muted-foreground">
            {t(
              "Tersedia di Pro dan Max, lengkap dengan 500 energy sebulan.",
              "Available on Pro and Max, with 500 energy a month."
            )}
          </p>
        </div>
      </div>

      <Button
        variant="secondary"
        size="lg"
        className="w-full sm:w-fit"
        nativeButton={false}
        render={<Link href={checkoutRoute("pro")} />}
      >
        {t("Lihat Pro", "See Pro")}
      </Button>
    </div>
  )
}
