"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { billingApi } from "@/lib/api/billing"
import { messageForUser } from "@/lib/api/error"
import { billingQuery } from "@/lib/query/options"
import { queryKeys } from "@/lib/query/keys"
import { toast } from "sonner"

export function useBilling() {
  return useQuery(billingQuery())
}

export function useTestPlan() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (plan: "free" | "pro" | "max") => billingApi.testPlan(plan),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.billing.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.session.all })
      toast.success("Paket berhasil diubah.")
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}
