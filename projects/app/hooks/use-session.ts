"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { authApi } from "@/lib/api/auth"
import { messageForUser } from "@/lib/api/error"
import { sessionQuery } from "@/lib/query/options"
import { toast } from "sonner"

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
