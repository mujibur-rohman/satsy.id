"use client"

import { CheckIcon } from "lucide-react"

import { useI18n } from "@/components/locale-provider"
import { Mascot, type MascotPose } from "@/components/mascot"
import { PublicLanguageSwitcher } from "@/components/public-language-switcher"
import { cn } from "@/lib/utils"
import { ONBOARDING_STEPS, type OnboardingStep } from "@/lib/api/types"

const STEP_POSES: Record<OnboardingStep, MascotPose> = {
  survey: "waving",
  plan: "documents",
  channels: "chatting",
}

export function OnboardingShell({
  step,
  title,
  description,
  children,
  actions,
}: {
  step: OnboardingStep
  title: string
  description?: string
  children: React.ReactNode
  actions: React.ReactNode
}) {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:gap-8 sm:px-8 sm:py-8">
      <div className="flex justify-end">
        <PublicLanguageSwitcher />
      </div>
      <StepIndicator step={step} />
      <div className="flex flex-col gap-6 rounded-2xl border border-border bg-card p-6 shadow-card sm:gap-8 sm:p-8">
        <header className="flex flex-col items-start gap-4 sm:flex-row-reverse sm:items-center sm:gap-6">
          <Mascot
            pose={STEP_POSES[step]}
            size={112}
            decorative
            priority
            className="h-20 w-auto shrink-0 sm:h-28"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <h1 className="text-h1 text-balance text-foreground sm:text-display">
              {title}
            </h1>
            {description ? (
              <p className="max-w-[52ch] text-body text-pretty text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
        </header>
        <div>{children}</div>
        {actions ? (
          <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-6 [&>button]:min-h-12 [&>button]:flex-1 sm:[&>button]:min-w-36 sm:[&>button]:flex-none">
            {actions}
          </footer>
        ) : null}
      </div>
    </div>
  )
}

function StepIndicator({ step }: { step: OnboardingStep }) {
  const { t } = useI18n()
  const labels: Record<OnboardingStep, string> = {
    survey: t("Kenalan", "About you"),
    plan: t("Pilih paket", "Choose a plan"),
    channels: t("Mulai chat", "Start chatting"),
  }
  const current = ONBOARDING_STEPS.indexOf(step)

  return (
    <nav
      aria-label={t("Progres onboarding", "Onboarding progress")}
      className="flex flex-col gap-4"
    >
      <p className="text-caption text-muted-foreground" data-numeric>
        {t("Langkah", "Step")} {current + 1} {t("dari", "of")}{" "}
        {ONBOARDING_STEPS.length} · {labels[step]}
      </p>
      <ol className="grid grid-cols-4 gap-2 sm:gap-4">
        {ONBOARDING_STEPS.map((name, index) => (
          <li
            key={name}
            aria-current={index === current ? "step" : undefined}
            className="flex flex-col gap-2"
          >
            <span
              className={cn(
                "h-1 rounded-4xl",
                index <= current ? "bg-primary" : "bg-border"
              )}
            />
            <span
              className={cn(
                "flex items-center gap-1 text-caption",
                index === current
                  ? "font-semibold text-primary-text"
                  : "text-muted-foreground"
              )}
            >
              {index < current ? (
                <CheckIcon className="size-3 shrink-0" aria-hidden="true" />
              ) : null}
              {labels[name]}
              {index < current ? (
                <span className="sr-only">{t(", selesai", ", completed")}</span>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
    </nav>
  )
}
