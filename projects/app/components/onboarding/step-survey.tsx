"use client"

import * as React from "react"
import { BriefcaseBusinessIcon, HouseIcon, LayersIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useSaveSurvey } from "@/hooks/use-onboarding"
import type { UseCase, UserRole } from "@/lib/api/types"
import { OnboardingShell } from "./onboarding-shell"

const USE_CASE_OPTIONS: {
  value: UseCase
  label: string
  icon: typeof HouseIcon
}[] = [
  { value: "kerja", label: "Kerjaan", icon: BriefcaseBusinessIcon },
  { value: "pribadi", label: "Urusan pribadi", icon: HouseIcon },
  { value: "keduanya", label: "Dua-duanya", icon: LayersIcon },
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
 * untuk nada pesan proaktif.
 */
export function StepSurvey() {
  const [useCase, setUseCase] = React.useState<UseCase>()
  const [role, setRole] = React.useState<UserRole>()
  const save = useSaveSurvey()

  return (
    <OnboardingShell
      step="survey"
      title="Kenalan dulu, yuk."
      description="Ceritain sedikit tentang harimu, biar satsy tahu cara bantu kamu. Boleh dilewati juga."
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
            Pilih paket
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-8">
        <Question label="Apa yang mau kamu bikin lebih rapi?">
          <ToggleGroup
            value={useCase ? [useCase] : []}
            onValueChange={(value) => setUseCase(value[0] as UseCase)}
            variant="outline"
            disabled={save.isPending}
            aria-label="Kebutuhan kamu"
            className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {USE_CASE_OPTIONS.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="min-h-16 gap-2"
              >
                <option.icon aria-hidden="true" />
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Question>

        <Question label="Keseharian kamu paling dekat dengan…">
          <ToggleGroup
            value={role ? [role] : []}
            onValueChange={(value) => setRole(value[0] as UserRole)}
            variant="outline"
            disabled={save.isPending}
            aria-label="Keseharian kamu"
            className="flex w-full flex-wrap gap-3"
          >
            {ROLE_OPTIONS.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="min-h-12 px-4"
              >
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
