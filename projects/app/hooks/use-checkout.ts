"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { billingApi } from "@/lib/api/billing"
import { messageForUser } from "@/lib/api/error"
import { onboardingApi } from "@/lib/api/onboarding"
import type { BillingPeriod } from "@/lib/api/types"
import type { PaidTier } from "@/lib/checkout"
import { queryKeys } from "@/lib/query/keys"

interface ActivateInput {
  tier: PaidTier
  period: BillingPeriod
  /** Datang dari layar pilih paket — langkah onboarding-nya ikut dimajukan. */
  onboarding: boolean
}

/**
 * Belum ada payment gateway, jadi "bayar" di sini memakai jalur uji
 * `/billing/test-plan`. Server menolaknya begitu gateway disetel, sehingga
 * tombol ini tidak pernah bisa melewati pembayaran sungguhan.
 */
export function useActivatePlan() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ tier, period, onboarding }: ActivateInput) => {
      await billingApi.testPlan(tier, period)

      if (onboarding) {
        await onboardingApi.plan("paid")
      }
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.billing.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.session.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.onboarding.all }),
      ]),
    onError: (error) => toast.error(messageForUser(error)),
  })
}
