"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { useOnboardingState } from "@/hooks/use-onboarding"
import { googleSignInUrl } from "@/lib/api/auth"
import { ApiError, messageForUser } from "@/lib/api/error"
import type { ChannelSelection } from "@/lib/api/types"
import { ChannelHandoff } from "./channel-handoff"
import { StepChannels } from "./step-channels"
import { StepPlan } from "./step-plan"
import { StepProactive } from "./step-proactive"
import { StepSurvey } from "./step-survey"

export function OnboardingFlow() {
  const router = useRouter()
  const { data: state, isPending, error } = useOnboardingState()
  const [selection, setSelection] = React.useState<ChannelSelection>()

  // Onboarding selesai — tidak ada lagi yang perlu ditanyakan di sini.
  React.useEffect(() => {
    if (state && !state.nextStep && !selection) {
      router.replace("/")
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
    case "proactive":
      return <StepProactive />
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
    <div className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-8 px-6 py-12">
      <Skeleton className="h-1 w-full" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </div>
      <Skeleton className="h-32 w-full" />
    </div>
  )
}

function OnboardingError({ error }: { error: Error }) {
  const needsSignIn = error instanceof ApiError && error.isUnauthorized

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-xl flex-col justify-center gap-4 px-6 py-12">
      <h1 className="text-h2 text-foreground">
        {needsSignIn ? "Masuk dulu ya" : "Onboarding belum bisa dimuat"}
      </h1>
      <p className="max-w-[70ch] text-body text-muted-foreground">
        {messageForUser(error)}
      </p>
      {needsSignIn ? (
        <Button
          nativeButton={false}
          className="w-fit"
          render={<a href={googleSignInUrl()} />}
        >
          Lanjutkan dengan Google
        </Button>
      ) : null}
    </div>
  )
}

function Redirecting() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <Spinner />
      <span className="sr-only">Membuka dashboard</span>
    </div>
  )
}
