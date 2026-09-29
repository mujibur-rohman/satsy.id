"use client"

import * as React from "react"
import {
  AlarmClockIcon,
  ListChecksIcon,
  NotebookPenIcon,
  FolderSearchIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useSaveSurvey } from "@/hooks/use-onboarding"
import { useSession } from "@/hooks/use-session"
import type { OnboardingNeed } from "@/lib/api/types"
import { timeZoneOptions } from "@/lib/timezones"
import { OnboardingShell } from "./onboarding-shell"
import { useI18n } from "@/components/locale-provider"
import styles from "./survey.module.css"

const NEEDS: {
  value: OnboardingNeed
  label: [string, string]
  icon: typeof AlarmClockIcon
}[] = [
  {
    value: "reminders",
    label: ["Lupa jadwal atau janji", "Forgetting plans or appointments"],
    icon: AlarmClockIcon,
  },
  {
    value: "tasks",
    label: [
      "Tugas banyak, gak ada yang ingetin duedate",
      "Too many tasks, no one reminds me of the due dates",
    ],
    icon: ListChecksIcon,
  },
  {
    value: "notes",
    label: ["Lupa catatan penting", "Important notes forgotten"],
    icon: NotebookPenIcon,
  },
  {
    value: "files",
    label: [
      "Susah nemuin foto atau dokumen",
      "Struggling to find photos or documents",
    ],
    icon: FolderSearchIcon,
  },
]
export function StepSurvey() {
  const { locale, t } = useI18n()
  const { user } = useSession()
  const [needs, setNeeds] = React.useState<OnboardingNeed[]>([])
  const [timezone, setTimezone] = React.useState<string>()
  const selectedTimezone = timezone ?? user?.timezone
  const timezoneOptions = React.useMemo(
    () => timeZoneOptions(locale, selectedTimezone),
    [locale, selectedTimezone]
  )
  const selectedTimezoneOption =
    timezoneOptions.find((option) => option.value === selectedTimezone) ?? null
  const save = useSaveSurvey()

  return (
    <OnboardingShell
      step="survey"
      title={t("Kenalan dulu yuk,", "Let’s get to know each other.")}
      description={t(
        "Halo, aku Satsy yang akan bantu kamu dengan satset. Ceritakan dong apa yang paling dekat dengan keseharianmu. Boleh dilewati juga.",
        "Hello, I’m Satsy who will help you quickly. Please tell us what feels closest to your everyday life. You can skip this too."
      )}
      actions={
        <>
          <Button
            variant="text"
            onClick={() => save.mutate({})}
            disabled={save.isPending}
          >
            {t("Lewati", "Skip")}
          </Button>
          <Button
            onClick={() => save.mutate({ needs, timezone: selectedTimezone })}
            loading={save.isPending}
          >
            {t("Selanjutnya", "Next")}
          </Button>
        </>
      }
    >
      <div className={styles.questions}>
        <fieldset className={styles.question}>
          <legend>
            {t(
              "Apa yang biasanya paling sering bikin kamu keteteran?",
              "What usually trips you up the most?"
            )}
          </legend>
          <p id="needs-hint" className={styles.hint}>
            {t("Boleh pilih lebih dari satu.", "You can choose more than one.")}
          </p>
          <ToggleGroup
            multiple
            value={needs}
            onValueChange={(value) => setNeeds(value as OnboardingNeed[])}
            variant="outline"
            disabled={save.isPending}
            aria-label={t("Kebutuhan kamu", "What you need")}
            aria-describedby="needs-hint"
            className={styles.needs}
          >
            {NEEDS.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className={styles.need}
              >
                <option.icon aria-hidden="true" />
                <span>{t(...option.label)}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </fieldset>
        <fieldset className={styles.question}>
          <legend>{t("Zona waktu kamu", "Your timezone")}</legend>
          <p id="timezone-hint" className={styles.hint}>
            {t(
              "Dipakai untuk jadwal dan pengingat. Kalau sudah sesuai, lanjut saja.",
              "Used for schedules and reminders. If it looks right, just continue."
            )}
          </p>
          <Combobox
            items={timezoneOptions}
            value={selectedTimezoneOption}
            onValueChange={(option) => option && setTimezone(option.value)}
            isItemEqualToValue={(option, current) =>
              option.value === current.value
            }
          >
            <ComboboxInput
              className="h-12 w-full sm:max-w-md"
              aria-label={t("Zona waktu", "Timezone")}
              aria-describedby="timezone-hint"
              placeholder={t(
                "Cari kota atau zona waktu",
                "Search city or timezone"
              )}
              disabled={save.isPending}
            />
            <ComboboxContent>
              <ComboboxEmpty>
                {t("Zona waktu tidak ditemukan.", "No timezone found.")}
              </ComboboxEmpty>
              <ComboboxList>
                {(option: { value: string; label: string }) => (
                  <ComboboxItem key={option.value} value={option}>
                    {option.label}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
        </fieldset>
      </div>
    </OnboardingShell>
  )
}
