"use client"

import { useQuery } from "@tanstack/react-query"

import { billingQuery } from "@/lib/query/options"

export function useBilling() {
  return useQuery(billingQuery())
}
