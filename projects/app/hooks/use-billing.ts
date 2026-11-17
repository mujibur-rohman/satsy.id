"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { useI18n } from "@/components/locale-provider"
import { billingApi } from "@/lib/api/billing"
import { messageForUser } from "@/lib/api/error"
import { billingQuery } from "@/lib/query/options"
import { queryKeys } from "@/lib/query/keys"
import { toast } from "@/components/mantine/notifications"

export function useBilling() {
  return useQuery(billingQuery())
}

export function useTestPlan() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (plan: "free" | "small" | "pro" | "max") =>
      billingApi.testPlan(plan),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.billing.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.session.all })
      toast.success("Paket berhasil diubah.")
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

/** Membatalkan atau melanjutkan paket berbayar. Sesi ikut disegarkan. */
function usePlanCancellation(
  request: () => Promise<unknown>,
  success: { id: string; en: string }
) {
  const queryClient = useQueryClient()
  const { t } = useI18n()

  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      toast.success(t(success.id, success.en))
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.billing.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.session.all }),
      ])
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useCancelPlan() {
  return usePlanCancellation(billingApi.cancel, {
    id: "Langganan dibatalkan. Paketmu tetap aktif sampai akhir periode.",
    en: "Subscription cancelled. Your plan stays active until the period ends.",
  })
}

export function useResumePlan() {
  return usePlanCancellation(billingApi.resume, {
    id: "Langganan dilanjutkan.",
    en: "Subscription resumed.",
  })
}
