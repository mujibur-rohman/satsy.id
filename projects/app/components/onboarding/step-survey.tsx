"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useSaveSurvey } from "@/hooks/use-onboarding"
import type { UseCase, UserRole } from "@/lib/api/types"
import { OnboardingShell } from "./onboarding-shell"

const USE_CASE_OPTIONS: { value: UseCase; label: string }[] = [
  { value: "kerja", label: "Kerjaan" },
  { value: "pribadi", label: "Urusan pribadi" },
  { value: "keduanya", label: "Dua-duanya" },
]

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: "karyawan", label: "Karyawan" },
  { value: "freelance", label: "Freelance" },
  { value: "usaha", label: "Punya usaha" },
  { value: "mahasiswa", label: "Mahasiswa" },
  { value: "lainnya", label: "Lainnya" },
]

/**
 * F01 §4.2. Dua pertanyaan, satu layar, keduanya bisa dilewati.
 *
 * Jawabannya bukan hiasan: keduanya dipakai F09 untuk persona awal dan F08
 * untuk nada brief pagi.
 */
export function StepSurvey() {
  const [useCase, setUseCase] = React.useState<UseCase>()
  const [role, setRole] = React.useState<UserRole>()
  const save = useSaveSurvey()

  return (
    <OnboardingShell
      step="survey"
      title="Biar satsy langsung nyambung sama kamu"
      description="Dua pertanyaan, dan dua-duanya boleh dilewati."
      actions={
        <>
          <Button
            variant="ghost"
            onClick={() => save.mutate({})}
            disabled={save.isPending}
          >
            Lewati
          </Button>
          <Button
            onClick={() => save.mutate({ useCase, role })}
            disabled={save.isPending}
          >
            {save.isPending ? <Spinner data-icon="inline-start" /> : null}
            Lanjut
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-8">
        <Question label="Kamu bakal pakai satsy buat apa?">
          <ToggleGroup
            value={useCase ? [useCase] : []}
            onValueChange={(value) => setUseCase(value[0] as UseCase)}
            className="flex-wrap"
          >
            {USE_CASE_OPTIONS.map((option) => (
              <ToggleGroupItem key={option.value} value={option.value}>
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Question>

        <Question label="Sehari-hari kamu ngapain?">
          <ToggleGroup
            value={role ? [role] : []}
            onValueChange={(value) => setRole(value[0] as UserRole)}
            className="flex-wrap"
          >
            {ROLE_OPTIONS.map((option) => (
              <ToggleGroupItem key={option.value} value={option.value}>
                {option.label}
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
