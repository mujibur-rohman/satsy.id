"use client"

import { useQuery } from "@tanstack/react-query"

import { memorySearchQuery } from "@/lib/query/options"

export function useMemorySearch(query: string) {
  return useQuery(memorySearchQuery(query))
}
