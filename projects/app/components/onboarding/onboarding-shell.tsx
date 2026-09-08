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
  planLayout = false,
  largeTitle = false,
}: {
  step: OnboardingStep
  title: string
  description?: string
  children: React.ReactNode
  actions: React.ReactNode
  planLayout?: boolean
  largeTitle?: boolean
}) {
  return (
    <div
      className={cn(
        "mx-auto flex min-h-svh w-full max-w-5xl flex-col gap-6 px-4 py-4 sm:gap-8 sm:px-8 sm:py-8"
      )}
    >
      <div className="flex justify-end">
        <PublicLanguageSwitcher />
      </div>
      {!planLayout ? <StepIndicator step={step} /> : null}
      <div
        className={cn(
          "flex flex-col rounded-3xl border border-border bg-card shadow-xs",
          planLayout
            ? "gap-8 p-6 sm:gap-10 sm:p-10 lg:p-12"
            : "gap-2 p-6 sm:gap-3 sm:p-10 lg:p-12"
        )}
      >
        <header className="flex flex-col items-start gap-4 sm:flex-row-reverse sm:items-start sm:gap-6">
          <Mascot
            pose={STEP_POSES[step]}
            size={112}
            decorative
            priority
            className="h-20 w-auto shrink-0 sm:h-32"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <h1
              className={cn(
                "font-sans font-bold tracking-tight text-balance text-foreground",
                largeTitle
                  ? "text-4xl leading-[1.08] sm:text-5xl lg:text-6xl"
                  : "text-3xl sm:text-4xl"
              )}
            >
              {title}
            </h1>
            {description ? (
              <p className="max-w-[48ch] text-body text-pretty text-muted-foreground">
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
      <ol className="grid max-w-2xl grid-cols-3 gap-2 sm:gap-4">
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
