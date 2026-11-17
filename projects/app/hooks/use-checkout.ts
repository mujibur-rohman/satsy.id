"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "@/components/mantine/notifications"

import { billingApi } from "@/lib/api/billing"
import { messageForUser } from "@/lib/api/error"
import { onboardingApi } from "@/lib/api/onboarding"
import type { BillingPeriod, BillingPlan, Payment } from "@/lib/api/types"
import type { PaidTier } from "@/lib/checkout"
import { queryKeys } from "@/lib/query/keys"
import {
  paymentChannelsQuery,
  paymentQuery,
  paymentsQuery,
} from "@/lib/query/options"

interface ActivateInput {
  tier: PaidTier
  period: BillingPeriod
  /** Datang dari layar pilih paket — langkah onboarding-nya ikut dimajukan. */
  onboarding: boolean
}

/**
 * Mode uji, selama payment gateway belum disetel: "bayar" memakai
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

export function usePaymentChannels(enabled: boolean) {
  return useQuery({ ...paymentChannelsQuery(), enabled })
}

export function usePayments() {
  return useQuery(paymentsQuery())
}

interface CheckoutInput {
  plan: BillingPlan
  method: string
  requestKey: string
}

/** Membuat tagihan Tripay. Hasilnya langsung ditaruh di cache halaman bayar. */
export function useCheckout() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ plan, method, requestKey }: CheckoutInput) =>
      billingApi.checkout(plan, method, requestKey),
    onSuccess: (payment) => {
      queryClient.setQueryData(queryKeys.billing.payment(payment.id), payment)
      return queryClient.invalidateQueries({
        queryKey: queryKeys.billing.payments(),
        exact: true,
      })
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

const POLL_MS = 5_000
/** Tiap sekian polling, tanya Tripay langsung — webhook bisa telat. */
const ASK_GATEWAY_EVERY = 6

/**
 * Status satu tagihan, diperbarui selama masih menunggu dibayar. Biasanya
 * webhook yang mengubahnya di server; sesekali Tripay ditanya langsung, supaya
 * pembayaran tetap terbaca kalau webhook-nya tidak pernah sampai.
 */
export function usePayment(id: string) {
  const polls = React.useRef(0)

  return useQuery({
    ...paymentQuery(id),
    queryFn: () => {
      polls.current += 1
      if (polls.current % ASK_GATEWAY_EVERY !== 0) {
        return billingApi.payment(id)
      }
      return billingApi.checkPayment(id).catch(() => billingApi.payment(id))
    },
    refetchInterval: (query) => (isWaiting(query.state.data) ? POLL_MS : false),
    refetchIntervalInBackground: false,
  })
}

export function isWaiting(payment: Payment | undefined): boolean {
  return (
    payment?.status === "pending" &&
    new Date(payment.expiresAt).getTime() > Date.now()
  )
}

/** Tombol "Cek status": selalu ke Tripay, dan jujur kalau belum masuk. */
export function useCheckPayment(id: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => billingApi.checkPayment(id),
    onSuccess: (payment) =>
      queryClient.setQueryData(queryKeys.billing.payment(id), payment),
    onError: (error) => toast.error(messageForUser(error)),
  })
}
