"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { calendarApi } from "@/lib/api/calendar"
import { calendarConnectionQuery } from "@/lib/query/options"
import { queryKeys } from "@/lib/query/keys"

export function useCalendarConnection() {
  return useQuery(calendarConnectionQuery())
}

export function useDisconnectCalendar() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: calendarApi.disconnect,
    onSuccess: () =>
      client.invalidateQueries({ queryKey: queryKeys.calendar.connection() }),
  })
}

export function useSyncCalendar() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: calendarApi.sync,
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: queryKeys.calendar.connection() }),
        client.invalidateQueries({ queryKey: queryKeys.items.all }),
      ])
    },
  })
}
