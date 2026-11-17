"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { authApi } from "@/lib/api/auth"
import { messageForUser } from "@/lib/api/error"
import type { CurrentUser } from "@/lib/api/types"
import { translate } from "@/lib/i18n"
import { sessionQuery } from "@/lib/query/options"
import { queryKeys } from "@/lib/query/keys"
import { toast } from "@/components/mantine/notifications"

export function useSession() {
  const { data, isPending, isError } = useQuery(sessionQuery())

  return {
    user: data ?? null,
    isSignedIn: Boolean(data),
    isPending,
    isError,
  }
}

export function useLogout() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => authApi.logout(),
    onSuccess: () => {
      // Sesi hilang, jadi seluruh cache ikut dibuang — bukan hanya sesinya.
      queryClient.clear()
      window.location.href = "/"
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useUpdateAccount() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: authApi.updateAccount,
    onSuccess: (account) => {
      const current = queryClient.getQueryData<CurrentUser | null>(
        queryKeys.session.me()
      )

      queryClient.setQueryData<CurrentUser | null>(
        queryKeys.session.me(),
        (user) => (user ? { ...user, ...account } : user)
      )
      toast.success(
        translate(
          current?.locale ?? "id-ID",
          "Nama akun diperbarui",
          "Account name updated"
        )
      )
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}
