"use client"

import * as React from "react"
import { LockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { useI18n } from "@/components/locale-provider"
import { useChoosePlan, useChooseChannels } from "@/hooks/use-onboarding"
import type { Channel, ChannelSelection } from "@/lib/api/types"
import { OnboardingShell } from "./onboarding-shell"

/**
 * F01 §4.5. Layar terakhir onboarding.
 *
 * WhatsApp ditampilkan meski terkunci, bukan disembunyikan: pengguna gratis
 * perlu tahu apa yang mereka lewatkan, dan ini titik paling wajar untuk
 * menawarkan trial.
 */
export function StepChannels({
  whatsappAvailable,
  trialAvailable,
  onLinked,
}: {
  whatsappAvailable: boolean
  trialAvailable: boolean
  onLinked: (selection: ChannelSelection) => void
}) {
  const { t } = useI18n()
  const [channels, setChannels] = React.useState<Channel[]>(["telegram"])
  const [showEmptyError, setShowEmptyError] = React.useState(false)

  const submit = useChooseChannels(onLinked)
  const startTrial = useChoosePlan()

  function toggle(channel: Channel, checked: boolean) {
    setShowEmptyError(false)
    setChannels((current) =>
      checked
        ? [...current, channel]
        : current.filter((name) => name !== channel)
    )
  }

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
              "Pilih Telegram, WhatsApp, atau dua-duanya. Semua catatan tetap nyambung.",
              "Choose Telegram, WhatsApp, or both. Everything stays in sync."
            )
          : t(
              "Mulai dari Telegram. Satsy siap bantu langsung dari chat kamu.",
              "Start with Telegram. Satsy is ready to help right from your chat."
            )
      }
      actions={
        <Button
          onClick={onContinue}
          disabled={submit.isPending || startTrial.isPending}
        >
          {submit.isPending ? <Spinner data-icon="inline-start" /> : null}
          {t("Hubungkan chat", "Connect chat")}
        </Button>
      }
    >
      <FieldGroup>
        <FieldLabel htmlFor="channel-telegram">
          <Field orientation="horizontal" className="p-4">
            <Checkbox
              id="channel-telegram"
              disabled={submit.isPending || startTrial.isPending}
              aria-invalid={showEmptyError}
              checked={channels.includes("telegram")}
              onCheckedChange={(checked) => toggle("telegram", checked)}
            />
            <FieldContent>
              <FieldTitle>Telegram</FieldTitle>
              <FieldDescription>
                {t(
                  "Catat, atur, dan ingatkan lewat chat Telegram.",
                  "Capture, organize, and get reminders through Telegram."
                )}
              </FieldDescription>
            </FieldContent>
          </Field>
        </FieldLabel>

        {whatsappAvailable ? (
          <FieldLabel htmlFor="channel-whatsapp">
            <Field orientation="horizontal" className="p-4">
              <Checkbox
                id="channel-whatsapp"
                disabled={submit.isPending || startTrial.isPending}
                aria-invalid={showEmptyError}
                checked={channels.includes("whatsapp")}
                onCheckedChange={(checked) => toggle("whatsapp", checked)}
              />
              <FieldContent>
                <FieldTitle>WhatsApp</FieldTitle>
                <FieldDescription>
                  {t(
                    "Bawa satsy ke WhatsApp yang kamu pakai tiap hari.",
                    "Bring Satsy to the WhatsApp you use every day."
                  )}
                </FieldDescription>
              </FieldContent>
            </Field>
          </FieldLabel>
        ) : (
          <LockedWhatsApp
            trialAvailable={trialAvailable}
            pending={startTrial.isPending}
            onStartTrial={() => startTrial.mutate("trial")}
          />
        )}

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

function LockedWhatsApp({
  trialAvailable,
  pending,
  onStartTrial,
}: {
  trialAvailable: boolean
  pending: boolean
  onStartTrial: () => void
}) {
  const { t } = useI18n()

  return (
    <div className="flex w-full flex-col gap-3 rounded-xl border border-border bg-background p-6">
      <div className="flex items-start gap-2">
        <LockIcon
          className="mt-0.5 size-4 shrink-0 text-faint-foreground"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-0.5">
          <p className="text-label text-foreground">WhatsApp</p>
          <p className="text-caption text-muted-foreground">
            {trialAvailable
              ? t(
                  "Tersedia di Pro. Bisa dicoba gratis 7 hari.",
                  "Available on Pro. Try it free for 7 days."
                )
              : t("Tersedia dengan paket Pro.", "Available with the Pro plan.")}
          </p>
        </div>
      </div>

      {trialAvailable ? (
        <Button
          variant="secondary"
          size="sm"
          className="w-fit"
          onClick={onStartTrial}
          disabled={pending}
        >
          {pending ? <Spinner data-icon="inline-start" /> : null}
          {t("Coba gratis 7 hari", "Try free for 7 days")}
        </Button>
      ) : null}
    </div>
  )
}
