"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { Mascot } from "@/components/mascot"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { useOnboardingState } from "@/hooks/use-onboarding"
import { googleSignInUrl } from "@/lib/api/auth"
import { ApiError, messageForUser } from "@/lib/api/error"
import type { ChannelSelection } from "@/lib/api/types"
import { ROUTES } from "@/lib/routes"
import { useI18n } from "@/components/locale-provider"
import { ChannelHandoff } from "./channel-handoff"
import { StepChannels } from "./step-channels"
import { StepPlan } from "./step-plan"
import { StepSurvey } from "./step-survey"

export function OnboardingFlow() {
  const router = useRouter()
  const { data: state, isPending, error } = useOnboardingState()
  const [selection, setSelection] = React.useState<ChannelSelection>()

  // Onboarding selesai — tidak ada lagi yang perlu ditanyakan di sini,
  // jadi langsung ke dashboard.
  React.useEffect(() => {
    if (state && !state.nextStep && !selection) {
      router.replace(ROUTES.dashboard)
    }
  }, [state, selection, router])

  if (selection) {
    return <ChannelHandoff selection={selection} />
  }

  if (isPending) {
    return <OnboardingSkeleton />
  }

  if (error) {
    return <OnboardingError error={error} />
  }

  if (!state.nextStep) {
    return <Redirecting />
  }

  switch (state.nextStep) {
    case "survey":
      return <StepSurvey />
    case "plan":
      return <StepPlan trialAvailable={state.trialAvailable} />
    case "channels":
      return (
        <StepChannels
          whatsappAvailable={state.whatsappAvailable}
          trialAvailable={state.trialAvailable}
          onLinked={setSelection}
        />
      )
  }
}

function OnboardingSkeleton() {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <Skeleton className="h-1 w-full" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
      <Skeleton className="h-80 w-full rounded-2xl" />
    </div>
  )
}

function OnboardingError({ error }: { error: Error }) {
  const { locale, t } = useI18n()
  const needsSignIn = error instanceof ApiError && error.isUnauthorized

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <Mascot pose="confused" size={112} decorative />
      <h1 className="text-h2 text-foreground">
        {needsSignIn
          ? t("Masuk dulu ya", "Please sign in first")
          : t("Yuk, coba buka lagi.", "Let's try that again.")}
      </h1>
      <p className="max-w-[70ch] text-body text-muted-foreground">
        {messageForUser(error)}
      </p>
      {needsSignIn ? (
        <Button
          nativeButton={false}
          className="w-fit"
          render={<a href={googleSignInUrl(undefined, locale)} />}
        >
          {t("Lanjutkan dengan Google", "Continue with Google")}
        </Button>
      ) : null}
    </div>
  )
}

function Redirecting() {
  const { t } = useI18n()

  return (
    <div className="flex min-h-svh items-center justify-center">
      <Spinner />
      <span className="sr-only">
        {t("Membuka dashboard", "Opening dashboard")}
      </span>
    </div>
  )
}
