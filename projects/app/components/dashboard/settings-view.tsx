"use client"

import { ChannelConnections } from "./channel-connections"
import { CalendarConnection } from "./calendar-connection"

import { useMemo, useState } from "react"
import {
  BellRingIcon,
  CalendarDaysIcon,
  CheckIcon,
  CircleUserRoundIcon,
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
import { useI18n } from "@/components/locale-provider"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { useChannels } from "@/hooks/use-channels"
import { usePreferences, useUpdatePreferences } from "@/hooks/use-preferences"
import { useSession, useUpdateAccount } from "@/hooks/use-session"
import type { Channel, CurrentUser, UserPreferences } from "@/lib/api/types"
import { personaRoleList } from "@/lib/persona"
import { timeZoneOptions as buildTimeZoneOptions } from "@/lib/timezones"

const CHANNEL_LABELS: Record<Channel, string> = {
  whatsapp: "WhatsApp",
  telegram: "Telegram",
}

/** Annotated rather than `as const`: every entry has to share one type, or the
 *  combobox infers its value from the first option alone. */
const LOCALE_OPTIONS: { value: UserPreferences["locale"]; label: string }[] = [
  { value: "id-ID", label: "Bahasa Indonesia" },
  { value: "en-US", label: "English (United States)" },
]

type Option = { value: string; label: string }
export type SettingsGroup = "account" | "preferences" | "connections"

export function SettingsView({ group }: { group: SettingsGroup }) {
  const { t } = useI18n()
  const needsPreferences = group !== "account"
  const needsChannels = group === "connections"
  const preferences = usePreferences({ enabled: needsPreferences })
  const channels = useChannels({ enabled: needsChannels })
  const session = useSession()

  if (
    session.isPending ||
    (needsPreferences && preferences.isPending) ||
    (needsChannels && channels.isPending)
  ) {
    return <SettingsSkeleton count={group === "connections" ? 2 : 1} />
  }

  if (
    (needsPreferences && preferences.isError) ||
    (needsChannels && channels.isError) ||
    session.isError ||
    !session.user
  ) {
    return (
      <div className="flex max-w-2xl items-start gap-3 rounded-xl border border-destructive/30 bg-destructive-tint p-4 text-destructive-text">
        <TriangleAlertIcon className="mt-0.5 size-5 shrink-0" />
        <div>
          <p className="text-label">
            {t("Pengaturan belum bisa dimuat", "Settings could not be loaded")}
          </p>
          <p className="mt-1 text-caption">
            {t(
              "Periksa koneksi, lalu muat ulang halaman ini.",
              "Check your connection, then reload this page."
            )}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      {group === "account" ? (
        <AccountSettings
          key={`${session.user.id}:${session.user.displayName ?? ""}`}
          initial={session.user}
        />
      ) : (
        <SettingsForm
          key={`${group}:${JSON.stringify(preferences.data)}`}
          group={group}
          initial={preferences.data!}
          linkedChannels={[
            ...new Set((channels.data ?? []).map((link) => link.channel)),
          ]}
        />
      )}
    </div>
  )
}

function AccountSettings({ initial }: { initial: CurrentUser }) {
  const { t } = useI18n()
  const update = useUpdateAccount()
  const [displayName, setDisplayName] = useState(initial.displayName ?? "")
  const name = displayName.trim()
  const changed = name !== (initial.displayName ?? "")
  const invalid = displayName.length > 0 && name.length === 0

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (changed && name) update.mutate({ displayName: name })
      }}
    >
      <SettingsSection
        icon={<CircleUserRoundIcon />}
        title={t("Akun", "Account")}
        description={t(
          "Atur nama yang dipakai Satsy untuk mengenali dan menyapa kamu.",
          "Set the name Satsy uses to recognize and address you."
        )}
      >
        <FieldGroup>
          <Field data-invalid={invalid}>
            <FieldLabel htmlFor="settings-display-name">
              {t("Nama", "Name")}
            </FieldLabel>
            <Input
              id="settings-display-name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={100}
              autoComplete="name"
              aria-invalid={invalid}
              disabled={update.isPending}
            />
            <FieldDescription>
              {t(
                "Nama ini tampil di aplikasi dan dipakai saat Satsy menyapa kamu.",
                "This name appears in the app and is used when Satsy addresses you."
              )}
            </FieldDescription>
            {invalid ? (
              <FieldError>
                {t("Nama tidak boleh kosong.", "Name cannot be empty.")}
              </FieldError>
            ) : null}
          </Field>

          <Field>
            <FieldLabel htmlFor="settings-email">Email</FieldLabel>
            <Input
              id="settings-email"
              disabled
              type="email"
              value={initial.email}
              readOnly
              aria-readonly="true"
            />
          </Field>

          <div className="flex justify-end">
            <Button
              type="submit"
              className="min-h-12 sm:min-w-36"
              loading={update.isPending}
              disabled={!changed || !name || update.isPending}
            >
              {t("Simpan nama", "Save name")}
            </Button>
          </div>
        </FieldGroup>
      </SettingsSection>
    </form>
  )
}

function SettingsForm({
  group,
  initial,
  linkedChannels,
}: {
  group: Exclude<SettingsGroup, "account">
  initial: UserPreferences
  linkedChannels: Channel[]
}) {
  const { locale, t } = useI18n()
  const update = useUpdatePreferences()
  const [draft, setDraft] = useState(initial)
  const [confirmSave, setConfirmSave] = useState(false)
  const changed = JSON.stringify(draft) !== JSON.stringify(initial)
  const timezoneChanged = draft.timezone !== initial.timezone
  const timezoneOptions = useMemo(
    () => buildTimeZoneOptions(locale, draft.timezone),
    [draft.timezone, locale]
  )
  const channelOptions = useMemo(
    () =>
      linkedChannels.map((channel) => ({
        value: channel,
        label: CHANNEL_LABELS[channel],
      })),
    [linkedChannels]
  )
  // The whole option, not its id: Base UI reads `label` off the selected value
  // to fill the input, so a bare string leaves "id-ID" where "Bahasa Indonesia"
  // belongs.
  const selectedTimezone =
    timezoneOptions.find((option) => option.value === draft.timezone) ?? null
  const selectedChannel =
    channelOptions.find((option) => option.value === draft.primaryChannel) ??
    null
  const selectedLocale =
    LOCALE_OPTIONS.find((option) => option.value === draft.locale) ?? null

  function set<K extends keyof UserPreferences>(
    key: K,
    value: UserPreferences[K]
  ) {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  const personas = personaRoleList(locale)

  return (
    <>
      <form
        className="flex max-w-3xl flex-col gap-8"
        onSubmit={(event) => {
          event.preventDefault()
          if (changed) setConfirmSave(true)
        }}
      >
        {group === "preferences" ? (
          <SettingsSection
            icon={<UserRoundIcon />}
            title={t("Gaya bicara Satsy", "How Satsy speaks")}
            description={t(
              "Pilih siapa yang menemani kamu di chat. Yang berubah cuma caranya bicara — apa yang dikerjakan tetap sama.",
              "Choose who accompanies you in chat. Only the voice changes — what Satsy does stays the same."
            )}
          >
            <div
              role="radiogroup"
              aria-label={t("Gaya bicara Satsy", "How Satsy speaks")}
              className="grid gap-3 sm:grid-cols-3"
            >
              {personas.map((persona) => {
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
        ) : null}

        {group === "connections" ? (
          <SettingsSection
            icon={<CalendarDaysIcon />}
            title={t("Google Calendar", "Google Calendar")}
            description={t(
              "Hubungkan kalender utama agar agenda Satsy tetap lengkap.",
              "Connect your primary calendar so Satsy has your complete schedule."
            )}
          >
            <CalendarConnection />
          </SettingsSection>
        ) : null}

        {group === "preferences" ? (
          <SettingsSection
            icon={<BellRingIcon />}
            title={t("Waktu dan pengingat", "Time and reminders")}
            description={t(
              "Zona waktu dipakai untuk membaca jadwal dan mengirim pengingat pada jam yang tepat.",
              "Your timezone is used to read schedules and send reminders at the right time."
            )}
          >
            <SettingRow
              label={t("Zona waktu", "Timezone")}
              htmlFor="settings-timezone"
            >
              <Combobox
                items={timezoneOptions}
                value={selectedTimezone}
                onValueChange={(option) =>
                  option && set("timezone", option.value)
                }
                isItemEqualToValue={(option, current) =>
                  option.value === current.value
                }
              >
                <ComboboxInput
                  id="settings-timezone"
                  className="h-12 w-full sm:w-96"
                  placeholder={t(
                    "Cari kota atau zona waktu",
                    "Search city or timezone"
                  )}
                />
                <ComboboxContent>
                  <ComboboxEmpty>
                    {t("Zona waktu tidak ditemukan.", "No timezone found.")}
                  </ComboboxEmpty>
                  <ComboboxList>
                    {(zone: Option) => (
                      <ComboboxItem
                        key={zone.value}
                        value={zone}
                        className="min-h-11"
                      >
                        {zone.label}
                      </ComboboxItem>
                    )}
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
            </SettingRow>
            {timezoneChanged ? (
              <p className="mt-3 rounded-lg bg-warning/15 px-3 py-2 text-caption text-warning-text">
                {t(
                  "Jadwal pengingat aktif akan disesuaikan agar tetap berbunyi pada jam lokal yang sama.",
                  "Active reminders will be adjusted to keep firing at the same local time."
                )}
              </p>
            ) : null}
          </SettingsSection>
        ) : null}

        {group === "connections" ? (
          <SettingsSection
            icon={<MessageCircleIcon />}
            title={t("Kanal aktif", "Active channel")}
            description={t(
              "Hanya satu kanal aktif. Chat dan pengingat dikirim ke kanal pilihanmu; kanal lain tidak digunakan.",
              "Only one channel is active. Chats and reminders use your selected channel; other channels stay inactive."
            )}
          >
            {linkedChannels.length > 0 ? (
              <SettingRow
                label={t("Kirim melalui", "Send through")}
                htmlFor="settings-channel"
              >
                <Combobox
                  items={channelOptions}
                  value={selectedChannel}
                  onValueChange={(option) =>
                    option && set("primaryChannel", option.value)
                  }
                  isItemEqualToValue={(option, current) =>
                    option.value === current.value
                  }
                >
                  <ComboboxInput
                    id="settings-channel"
                    className="h-12 w-full sm:w-72"
                    placeholder={t("Cari kanal", "Search channel")}
                  />
                  <ComboboxContent>
                    <ComboboxEmpty>
                      {t("Kanal tidak ditemukan.", "No channel found.")}
                    </ComboboxEmpty>
                    <ComboboxList>
                      {(channel: Option) => (
                        <ComboboxItem
                          key={channel.value}
                          value={channel}
                          className="min-h-11"
                        >
                          {channel.label}
                        </ComboboxItem>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
              </SettingRow>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t(
                  "Belum ada kanal yang tersambung. Sambungkan akun lewat chat untuk memilih kanal utama.",
                  "No channels are connected yet. Link an account through chat to choose a primary channel."
                )}
              </p>
            )}
            <ChannelConnections primaryChannel={initial.primaryChannel} />
          </SettingsSection>
        ) : null}

        {group === "preferences" ? (
          <SettingsSection
            icon={<LanguagesIcon />}
            title={t("Bahasa", "Language")}
            description={t(
              "Bahasa yang dipakai pada aplikasi dan pesan sistem.",
              "The language used by the app, agent, reminders, and system messages."
            )}
          >
            <SettingRow
              label={t("Bahasa aplikasi", "App language")}
              htmlFor="settings-language"
            >
              <Combobox
                items={LOCALE_OPTIONS}
                value={selectedLocale}
                onValueChange={(option) =>
                  option && set("locale", option.value)
                }
                isItemEqualToValue={(option, current) =>
                  option.value === current.value
                }
              >
                <ComboboxInput
                  id="settings-language"
                  className="h-12 w-full sm:w-72"
                  placeholder={t("Cari bahasa", "Search language")}
                />
                <ComboboxContent>
                  <ComboboxEmpty>
                    {t("Bahasa tidak ditemukan.", "No language found.")}
                  </ComboboxEmpty>
                  <ComboboxList>
                    {(option: Option) => (
                      <ComboboxItem
                        key={option.value}
                        value={option}
                        className="min-h-11"
                      >
                        {option.label}
                      </ComboboxItem>
                    )}
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
            </SettingRow>
            <p className="mt-2 text-caption text-muted-foreground">
              {t(
                "Perubahan ini berlaku untuk aplikasi, agent, pengingat, dan pesan sistem.",
                "This change applies to the app, agent, reminders, and system messages."
              )}
            </p>
          </SettingsSection>
        ) : null}

        <div className="sticky bottom-3 z-10 flex flex-col-reverse gap-2 rounded-xl border border-border bg-background/95 p-3 shadow-lg backdrop-blur sm:static sm:flex-row sm:justify-end sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none">
          <Button
            type="button"
            variant="outlined"
            className="min-h-12 sm:min-w-28"
            disabled={!changed || update.isPending}
            onClick={() => setDraft(initial)}
          >
            {t("Batalkan", "Reset")}
          </Button>
          <Button
            type="submit"
            className="min-h-12 sm:min-w-40"
            disabled={!changed || update.isPending}
          >
            {t("Simpan perubahan", "Save changes")}
          </Button>
        </div>
      </form>

      <AlertDialog open={confirmSave} onOpenChange={setConfirmSave}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("Simpan perubahan?", "Save changes?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "Pengaturan baru akan langsung dipakai oleh Satsy.",
                "Satsy will apply the new settings immediately."
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {timezoneChanged ? (
            <p className="text-sm text-muted-foreground">
              {t(
                `Jadwal pengingat aktif ikut disesuaikan ke ${draft.timezone}.`,
                `Active reminders will also be adjusted to ${draft.timezone}.`
              )}
            </p>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12" disabled={update.isPending}>
              {t("Periksa lagi", "Review")}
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
              {t("Ya, simpan", "Yes, save")}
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

function SettingsSkeleton({ count }: { count: number }) {
  const { t } = useI18n()

  return (
    <div
      className="flex max-w-3xl flex-col gap-8"
      aria-label={t("Memuat pengaturan", "Loading settings")}
    >
      {Array.from({ length: count }, (_, item) => (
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
