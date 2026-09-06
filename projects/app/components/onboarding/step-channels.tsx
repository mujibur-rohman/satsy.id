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
      title="Terakhir — mau pakai satsy di mana?"
      description={
        whatsappAvailable
          ? "Pilih dua-duanya juga boleh — datanya sama, tinggal chat dari mana aja."
          : undefined
      }
      actions={
        <Button onClick={onContinue} disabled={submit.isPending}>
          {submit.isPending ? <Spinner data-icon="inline-start" /> : null}
          Lanjut
        </Button>
      }
    >
      <FieldGroup>
        <FieldLabel htmlFor="channel-telegram">
          <Field orientation="horizontal">
            <Checkbox
              id="channel-telegram"
              checked={channels.includes("telegram")}
              onCheckedChange={(checked) => toggle("telegram", checked)}
            />
            <FieldContent>
              <FieldTitle>Telegram</FieldTitle>
              <FieldDescription>Langsung nyambung</FieldDescription>
            </FieldContent>
          </Field>
        </FieldLabel>

        {whatsappAvailable ? (
          <FieldLabel htmlFor="channel-whatsapp">
            <Field orientation="horizontal">
              <Checkbox
                id="channel-whatsapp"
                checked={channels.includes("whatsapp")}
                onCheckedChange={(checked) => toggle("whatsapp", checked)}
              />
              <FieldContent>
                <FieldTitle>WhatsApp</FieldTitle>
                <FieldDescription>Butuh satu langkah lagi</FieldDescription>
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
            Pilih minimal satu kanal — satsy hidupnya di dalam chat.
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
  return (
    <div className="flex w-full flex-col gap-3 rounded-lg border border-border bg-card p-3">
      <div className="flex items-start gap-2">
        <LockIcon
          className="mt-0.5 size-4 shrink-0 text-faint-foreground"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-0.5">
          <p className="text-label text-foreground">WhatsApp</p>
          <p className="text-caption text-muted-foreground">
            {trialAvailable ? "Cuma di Pro" : "Cuma di Pro dan selama trial"}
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
          Coba gratis 7 hari
        </Button>
      ) : null}
    </div>
  )
}
