"use client"

import { useMemo, useState } from "react"
import {
  BellRingIcon,
  CheckIcon,
  LanguagesIcon,
  MessageCircleIcon,
  TriangleAlertIcon,
  UserRoundIcon,
} from "lucide-react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useChannels } from "@/hooks/use-channels"
import { usePreferences, useUpdatePreferences } from "@/hooks/use-preferences"
import type { Channel, UserPersona, UserPreferences } from "@/lib/api/types"

const PERSONAS: Array<{
  value: UserPersona
  label: string
  description: string
}> = [
  {
    value: "ringkas",
    label: "Ringkas",
    description: "Jawaban pendek dan langsung ke inti.",
  },
  {
    value: "ramah",
    label: "Ramah",
    description: "Bahasa hangat dengan detail secukupnya.",
  },
  {
    value: "tegas",
    label: "Tegas",
    description: "Arahan jelas dan lebih lugas.",
  },
]

const TIMEZONES = [
  { value: "Asia/Jakarta", label: "Jakarta · WIB (UTC+7)" },
  { value: "Asia/Makassar", label: "Makassar · WITA (UTC+8)" },
  { value: "Asia/Jayapura", label: "Jayapura · WIT (UTC+9)" },
  { value: "Asia/Singapore", label: "Singapura (UTC+8)" },
  { value: "Asia/Kuala_Lumpur", label: "Kuala Lumpur (UTC+8)" },
  { value: "Asia/Tokyo", label: "Tokyo (UTC+9)" },
  { value: "Asia/Dubai", label: "Dubai (UTC+4)" },
  { value: "Europe/London", label: "London" },
  { value: "America/New_York", label: "New York" },
  { value: "Australia/Sydney", label: "Sydney" },
] as const

const CHANNEL_LABELS: Record<Channel, string> = {
  whatsapp: "WhatsApp",
  telegram: "Telegram",
}

export function SettingsView() {
  const preferences = usePreferences()
  const channels = useChannels()

  if (preferences.isPending || channels.isPending) {
    return <SettingsSkeleton />
  }

  if (preferences.isError || channels.isError) {
    return (
      <div className="flex max-w-2xl items-start gap-3 rounded-xl border border-destructive/30 bg-destructive-tint p-4 text-destructive-text">
        <TriangleAlertIcon className="mt-0.5 size-5 shrink-0" />
        <div>
          <p className="text-label">Pengaturan belum bisa dimuat</p>
          <p className="mt-1 text-caption">
            Periksa koneksi, lalu muat ulang halaman ini.
          </p>
        </div>
      </div>
    )
  }

  return (
    <SettingsForm
      key={JSON.stringify(preferences.data)}
      initial={preferences.data}
      linkedChannels={[...new Set(channels.data.map((link) => link.channel))]}
    />
  )
}

function SettingsForm({
  initial,
  linkedChannels,
}: {
  initial: UserPreferences
  linkedChannels: Channel[]
}) {
  const update = useUpdatePreferences()
  const [draft, setDraft] = useState(initial)
  const [confirmSave, setConfirmSave] = useState(false)
  const changed = JSON.stringify(draft) !== JSON.stringify(initial)
  const timezoneChanged = draft.timezone !== initial.timezone
  const timezoneOptions = useMemo(() => {
    if (TIMEZONES.some((zone) => zone.value === draft.timezone)) {
      return TIMEZONES
    }
    return [{ value: draft.timezone, label: draft.timezone }, ...TIMEZONES]
  }, [draft.timezone])

  function set<K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K]
  ) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  return (
    <>
      <form
        className="flex max-w-3xl flex-col gap-8"
        onSubmit={(event) => {
          event.preventDefault()
          if (changed) setConfirmSave(true)
        }}
      >
        <SettingsSection
          icon={<UserRoundIcon />}
          title="Gaya bicara Satsy"
          description="Pilih cara Satsy menyampaikan jawaban dan arahan kepadamu."
        >
          <div
            role="radiogroup"
            aria-label="Gaya bicara Satsy"
            className="grid gap-3 sm:grid-cols-3"
          >
            {PERSONAS.map((persona) => {
              const selected = draft.persona === persona.value
              return (
                <button
                  key={persona.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className="min-h-24 rounded-xl border border-border bg-background p-4 text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring aria-checked:border-primary aria-checked:bg-accent"
                  onClick={() => set("persona", persona.value)}
                >
                  <span className="flex items-center justify-between gap-2 text-label text-foreground">
                    {persona.label}
                    {selected ? (
                      <CheckIcon className="size-4 text-primary-text" />
                    ) : null}
                  </span>
                  <span className="mt-2 block text-caption text-muted-foreground">
                    {persona.description}
                  </span>
                </button>
              )
            })}
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<BellRingIcon />}
          title="Waktu dan pengingat"
          description="Zona waktu dipakai untuk membaca jadwal dan mengirim pengingat pada jam yang tepat."
        >
          <SettingRow label="Zona waktu" htmlFor="settings-timezone">
            <Select
              value={draft.timezone}
              onValueChange={(value) => value && set("timezone", value)}
            >
              <SelectTrigger
                id="settings-timezone"
                className="h-12 w-full sm:w-72"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {timezoneOptions.map((zone) => (
                  <SelectItem key={zone.value} value={zone.value}>
                    {zone.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>
          {timezoneChanged ? (
            <p className="mt-3 rounded-lg bg-warning/15 px-3 py-2 text-caption text-warning-text">
              Jadwal pengingat aktif akan disesuaikan agar tetap berbunyi pada
              jam lokal yang sama.
            </p>
          ) : null}
        </SettingsSection>

        <SettingsSection
          icon={<MessageCircleIcon />}
          title="Kanal utama"
          description="Kanal ini menjadi tujuan utama pesan dan pengingat dari Satsy."
        >
          {linkedChannels.length > 0 ? (
            <SettingRow label="Kirim melalui" htmlFor="settings-channel">
              <Select
                value={draft.primaryChannel}
                onValueChange={(value) =>
                  value && set("primaryChannel", value as Channel)
                }
              >
                <SelectTrigger
                  id="settings-channel"
                  className="h-12 w-full sm:w-72"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {linkedChannels.map((channel) => (
                    <SelectItem key={channel} value={channel}>
                      {CHANNEL_LABELS[channel]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </SettingRow>
          ) : (
            <p className="text-sm text-muted-foreground">
              Belum ada kanal yang tersambung. Sambungkan akun lewat chat untuk
              memilih kanal utama.
            </p>
          )}
        </SettingsSection>

        <SettingsSection
          icon={<LanguagesIcon />}
          title="Bahasa"
          description="Bahasa yang dipakai pada aplikasi dan pesan sistem."
        >
          <SettingRow label="Bahasa aplikasi" htmlFor="settings-language">
            <Select value={draft.locale} disabled>
              <SelectTrigger
                id="settings-language"
                className="h-12 w-full sm:w-72"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="id-ID">Bahasa Indonesia</SelectItem>
              </SelectContent>
            </Select>
          </SettingRow>
          <p className="mt-2 text-caption text-muted-foreground">
            Pilihan bahasa lain akan tersedia setelah dukungan terjemahan siap.
          </p>
        </SettingsSection>

        <div className="sticky bottom-3 z-10 flex flex-col-reverse gap-2 rounded-xl border border-border bg-background/95 p-3 shadow-lg backdrop-blur sm:static sm:flex-row sm:justify-end sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
          <Button
            type="button"
            variant="outline"
            className="min-h-12 sm:min-w-28"
            disabled={!changed || update.isPending}
            onClick={() => setDraft(initial)}
          >
            Batalkan
          </Button>
          <Button
            type="submit"
            className="min-h-12 sm:min-w-40"
            disabled={!changed || update.isPending}
          >
            Simpan perubahan
          </Button>
        </div>
      </form>

      <AlertDialog open={confirmSave} onOpenChange={setConfirmSave}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Simpan perubahan?</AlertDialogTitle>
            <AlertDialogDescription>
              Pengaturan baru akan langsung dipakai oleh Satsy.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {timezoneChanged ? (
            <p className="text-sm text-muted-foreground">
              Jadwal pengingat aktif ikut disesuaikan ke {draft.timezone}.
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12" disabled={update.isPending}>
              Periksa lagi
            </AlertDialogCancel>
            <AlertDialogAction
              className="min-h-12"
              disabled={update.isPending}
              onClick={() =>
                update.mutate(draft, {
                  onSuccess: () => setConfirmSave(false),
                })
              }
            >
              Ya, simpan
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function SettingsSection({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <section className="grid gap-5 border-b border-border pb-8 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-10">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-primary-text [&_svg]:size-4">
          {icon}
        </span>
        <div>
          <h2 className="font-heading text-h3 text-foreground">{title}</h2>
          <p className="mt-1 text-caption text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      <div>{children}</div>
    </section>
  )
}

function SettingRow({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor: string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6">
      <label htmlFor={htmlFor} className="text-label text-foreground">
        {label}
      </label>
      {children}
    </div>
  )
}

function SettingsSkeleton() {
  return (
    <div
      className="flex max-w-3xl flex-col gap-8"
      aria-label="Memuat pengaturan"
    >
      {[0, 1, 2, 3].map((item) => (
        <div
          key={item}
          className="grid gap-5 border-b border-border pb-8 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-10"
        >
          <div className="flex gap-3">
            <Skeleton className="size-9 shrink-0" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-full" />
            </div>
          </div>
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ))}
    </div>
  )
}
