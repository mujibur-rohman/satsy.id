"use client"

import { useRouter as useNextRouter } from "next/navigation"
import { useMemo, useTransition } from "react"
import { useNavigationPending } from "@/components/navigation-progress"

export function useRouter() {
  const router = useNextRouter()
  const [pending, startTransition] = useTransition()
  useNavigationPending(pending)
  return useMemo(
    () => ({
      ...router,
      push: (...args: Parameters<typeof router.push>) =>
        startTransition(() => router.push(...args)),
      replace: (...args: Parameters<typeof router.replace>) =>
        startTransition(() => router.replace(...args)),
      back: () => startTransition(() => router.back()),
      forward: () => startTransition(() => router.forward()),
      refresh: () => startTransition(() => router.refresh()),
    }),
    [router]
  )
}
