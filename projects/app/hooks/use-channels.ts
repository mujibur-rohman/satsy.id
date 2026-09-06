"use client"

import { useQuery } from "@tanstack/react-query"

import { channelsQuery } from "@/lib/query/options"

export function useChannels() {
  return useQuery(channelsQuery())
}
