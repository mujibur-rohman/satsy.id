"use client"

import * as React from "react"
import {
  AlarmClockIcon,
  ListChecksIcon,
  NotebookPenIcon,
  FolderSearchIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useSaveSurvey } from "@/hooks/use-onboarding"
import type { OnboardingNeed, UserPersona } from "@/lib/api/types"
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
const PERSONAS: {
  value: UserPersona
  label: [string, string]
  description: [string, string]
}[] = [
  {
    value: "ringkas",
    label: ["Asisten", "Assistant"],
    description: [
      "Singkat, langsung ke inti.",
      "Brief and straight to the point.",
    ],
  },
  {
    value: "ramah",
    label: ["Sobat", "Companion"],
    description: ["Santai, seperti teman.", "Relaxed, like a friend."],
  },
  {
    value: "tegas",
    label: ["Mandor", "Coach"],
    description: [
      "Tegas, biar urusan beres.",
      "Firm, to help you get things done.",
    ],
  },
]

export function StepSurvey() {
  const { t } = useI18n()
  const [needs, setNeeds] = React.useState<OnboardingNeed[]>([])
  const [persona, setPersona] = React.useState<UserPersona>()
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
            variant="ghost"
            onClick={() => save.mutate({})}
            disabled={save.isPending}
          >
            {t("Lewati", "Skip")}
          </Button>
          <Button
            onClick={() => save.mutate({ needs, persona })}
            disabled={save.isPending}
          >
            {save.isPending ? <Spinner data-icon="inline-start" /> : null}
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
          <legend>
            {t(
              "Kamu maunya Satsy ngobrol seperti apa?",
              "How would you like Satsy to talk to you?"
            )}
          </legend>
          <ToggleGroup
            value={persona ? [persona] : []}
            onValueChange={(value) =>
              setPersona(value[0] as UserPersona | undefined)
            }
            variant="outline"
            disabled={save.isPending}
            aria-label={t("Gaya bicara Satsy", "Satsy’s speaking style")}
            className={styles.personas}
          >
            {PERSONAS.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className={styles.persona}
              >
                <span className={styles.personaLabel}>
                  {t(...option.label)}
                </span>
                <span className={styles.personaDescription}>
                  {t(...option.description)}
                </span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </fieldset>
      </div>
    </OnboardingShell>
  )
}
