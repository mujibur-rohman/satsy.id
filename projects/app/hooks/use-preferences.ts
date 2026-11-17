"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "@/components/mantine/notifications"

import { messageForUser } from "@/lib/api/error"
import { preferencesApi } from "@/lib/api/preferences"
import type { CurrentUser } from "@/lib/api/types"
import { queryKeys } from "@/lib/query/keys"
import { preferencesQuery } from "@/lib/query/options"
import { translate } from "@/lib/i18n"

export function usePreferences({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({ ...preferencesQuery(), enabled })
}

export function useUpdatePreferences() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: preferencesApi.update,
    onSuccess: (preferences) => {
      queryClient.setQueryData(queryKeys.preferences.current(), preferences)
      queryClient.setQueryData<CurrentUser | null>(
        queryKeys.session.me(),
        (user) =>
          user
            ? {
                ...user,
                timezone: preferences.timezone,
                locale: preferences.locale,
                primaryChannel: preferences.primaryChannel,
              }
            : user
      )
      queryClient.invalidateQueries({ queryKey: queryKeys.items.all })
      toast.success(
        translate(preferences.locale, "Pengaturan tersimpan", "Settings saved")
      )
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}
