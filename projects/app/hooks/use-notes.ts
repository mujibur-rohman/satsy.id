"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "@/components/mantine/notifications"

import { messageForUser } from "@/lib/api/error"
import { memoriesApi } from "@/lib/api/memories"
import type { MemoryNoteInput, MemoryNotesQuery } from "@/lib/api/types"
import { queryKeys } from "@/lib/query/keys"
import { memoryNotesQuery } from "@/lib/query/options"
import { useI18n } from "@/components/locale-provider"

export function useNotes(query: MemoryNotesQuery = {}) {
  return useQuery(memoryNotesQuery(query))
}

export function useCreateNote() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: memoriesApi.createNote,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.memories.all })
      toast.success(t("Catatan tersimpan", "Note saved"))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useUpdateNote() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...input }: Partial<MemoryNoteInput> & { id: string }) =>
      memoriesApi.updateNote(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.memories.all })
      toast.success(t("Perubahan tersimpan", "Changes saved"))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}

export function useDeleteNote() {
  const { t } = useI18n()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: memoriesApi.removeNote,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.memories.all })
      toast.success(t("Catatan dihapus", "Note deleted"))
    },
    onError: (error) => toast.error(messageForUser(error)),
  })
}
