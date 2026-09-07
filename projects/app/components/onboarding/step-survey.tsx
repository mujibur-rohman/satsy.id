"use client"

import * as React from "react"
import { BriefcaseBusinessIcon, HouseIcon, LayersIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useSaveSurvey } from "@/hooks/use-onboarding"
import type { UseCase, UserRole } from "@/lib/api/types"
import { OnboardingShell } from "./onboarding-shell"
import { useI18n } from "@/components/locale-provider"

const USE_CASE_OPTIONS: {
  value: UseCase
  label: [string, string]
  icon: typeof HouseIcon
}[] = [
  { value: "kerja", label: ["Kerjaan", "Work"], icon: BriefcaseBusinessIcon },
  { value: "pribadi", label: ["Urusan pribadi", "Personal"], icon: HouseIcon },
  { value: "keduanya", label: ["Dua-duanya", "Both"], icon: LayersIcon },
]

const ROLE_OPTIONS: { value: UserRole; label: [string, string] }[] = [
  { value: "karyawan", label: ["Karyawan", "Employee"] },
  { value: "freelance", label: ["Freelance", "Freelancer"] },
  { value: "usaha", label: ["Punya usaha", "Business owner"] },
  { value: "mahasiswa", label: ["Mahasiswa", "Student"] },
  { value: "lainnya", label: ["Lainnya", "Other"] },
]

/**
 * F01 §4.2. Dua pertanyaan, satu layar, keduanya bisa dilewati.
 *
 * Jawabannya bukan hiasan: keduanya dipakai F09 untuk persona awal.
 */
export function StepSurvey() {
  const { t } = useI18n()
  const [useCase, setUseCase] = React.useState<UseCase>()
  const [role, setRole] = React.useState<UserRole>()
  const save = useSaveSurvey()

  return (
    <OnboardingShell
      step="survey"
      title={t("Kenalan dulu, yuk.", "Let's get to know you.")}
      description={t(
        "Ceritain sedikit tentang harimu, biar satsy tahu cara bantu kamu. Boleh dilewati juga.",
        "Tell us a little about your day so Satsy knows how to help. You can skip this too."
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
            onClick={() => save.mutate({ useCase, role })}
            disabled={save.isPending}
          >
            {save.isPending ? <Spinner data-icon="inline-start" /> : null}
            {t("Pilih paket", "Choose a plan")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-8">
        <Question
          label={t(
            "Apa yang mau kamu bikin lebih rapi?",
            "What would you like to organize?"
          )}
        >
          <ToggleGroup
            value={useCase ? [useCase] : []}
            onValueChange={(value) => setUseCase(value[0] as UseCase)}
            variant="outline"
            disabled={save.isPending}
            aria-label={t("Kebutuhan kamu", "What you need")}
            className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {USE_CASE_OPTIONS.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="min-h-16 gap-2"
              >
                <option.icon aria-hidden="true" />
                {t(...option.label)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Question>

        <Question
          label={t(
            "Keseharian kamu paling dekat dengan…",
            "Which best describes your day-to-day life?"
          )}
        >
          <ToggleGroup
            value={role ? [role] : []}
            onValueChange={(value) => setRole(value[0] as UserRole)}
            variant="outline"
            disabled={save.isPending}
            aria-label={t("Keseharian kamu", "Your day-to-day life")}
            className="flex w-full flex-wrap gap-3"
          >
            {ROLE_OPTIONS.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="min-h-12 px-4"
              >
                {t(...option.label)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Question>
      </div>
    </OnboardingShell>
  )
}

function Question({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 font-heading text-h3 text-foreground">
        {label}
      </legend>
      {children}
    </fieldset>
  )
}
