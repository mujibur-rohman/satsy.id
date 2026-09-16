"use client"

import { useQuery } from "@tanstack/react-query"

import { energyQuery } from "@/lib/query/options"

export function useEnergy() {
  return useQuery(energyQuery())
}
